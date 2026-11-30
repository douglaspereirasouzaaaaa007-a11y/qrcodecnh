import { describe, expect, test } from "bun:test";
import { Buffer } from "node:buffer";
import jsQR from "jsqr";
import { PNG } from "pngjs";
import QRCode from "qrcode";
import { qrDataUrl, qrSvg, QR_OPTIONS } from "../src/lib/qr-code.ts";

function readPng(dataUrl) {
  expect(dataUrl.startsWith("data:image/png;base64,")).toBe(true);
  return PNG.sync.read(Buffer.from(dataUrl.split(",")[1], "base64"));
}

function resizeNearest(image, size) {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const src =
        (Math.floor((y * image.height) / size) * image.width +
          Math.floor((x * image.width) / size)) *
        4;
      data.set(image.data.subarray(src, src + 4), (y * size + x) * 4);
    }
  }
  return { data, width: size, height: size };
}

function pngModules(png) {
  const size = png.width / QR_OPTIONS.scale - 2 * QR_OPTIONS.margin;
  const data = new Uint8Array(size * size);
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      data[row * size + col] =
        png.data[((row + 4) * 10 * png.width + (col + 4) * 10) * 4] === 0 ? 1 : 0;
    }
  }
  return data;
}

describe("QR Code denso compartilhado pelo painel, APIs e backup", () => {
  const paths = { CNH: "c", RG: "r", CHN: "n", CRLV: "v" };

  for (const [kind, path] of Object.entries(paths)) {
    test(`${kind}: leitura retorna o link exato em PNG e em tamanho de exibição`, async () => {
      const url = `https://dominio-personalizado.example/${path}/ab12cd34ef56`;
      const png = readPng(await qrDataUrl(url));
      expect(png.width).toBe(930);
      expect(png.height).toBe(930);
      for (const image of [png, resizeNearest(png, 279), resizeNearest(png, 186)]) {
        const decoded = jsQR(new Uint8ClampedArray(image.data), image.width, image.height);
        expect(decoded?.data).toBe(url);
        expect(decoded?.version).toBe(17);
      }
    });
  }

  test("não muda nem encurta uma URL longa de domínio de desenvolvimento", async () => {
    const url = `https://${"a".repeat(60)}.${"b".repeat(50)}.example/c/0123456789ab`;
    const png = readPng(await qrDataUrl(url));
    expect(jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data).toBe(url);
  });

  test("links que excedem a versão de referência aumentam a matriz sem perder dados", async () => {
    const url = `https://example.com/c/0123456789ab?dados=${"a1b2c3d4".repeat(40)}`;
    const png = readPng(await qrDataUrl(url));
    const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
    expect(decoded?.data).toBe(url);
    expect(decoded?.version).toBeGreaterThan(17);
    const size = 17 + 4 * decoded.version + 8;
    expect(png.width).toBe(size * 10);
    expect(png.height).toBe(size * 10);
    expect(await qrSvg(url)).toContain(`viewBox="0 0 ${size} ${size}"`);
  });

  test("pixels são pretos ou brancos, opacos, com módulos inteiros e margem livre", async () => {
    const png = readPng(await qrDataUrl("https://example.com/r/0123456789ab"));
    for (let y = 0; y < png.height; y++) {
      for (let x = 0; x < png.width; x++) {
        const i = (y * png.width + x) * 4;
        const block = (Math.floor(y / 10) * 10 * png.width + Math.floor(x / 10) * 10) * 4;
        const color = png.data[i];
        if (
          (color !== 0 && color !== 255) ||
          png.data[i + 1] !== color ||
          png.data[i + 2] !== color ||
          png.data[i + 3] !== 255 ||
          png.data[block] !== color
        ) {
          throw new Error(`Pixel inválido ou módulo fracionado em ${x},${y}`);
        }
        if ((x < 40 || y < 40 || x >= png.width - 40 || y >= png.height - 40) && color !== 255) {
          throw new Error("Margem de segurança do QR Code foi invadida.");
        }
      }
    }
  });

  test("documentos diferentes geram códigos diferentes; revalidação mantém o mesmo", async () => {
    const first = await qrDataUrl("https://example.com/c/0123456789ab");
    const second = await qrDataUrl("https://example.com/c/0123456789ac");
    expect(first).not.toBe(second);
    expect(await qrDataUrl("https://example.com/c/0123456789ab")).toBe(first);
  });

  test("backup SVG usa a mesma matriz densa, preto e branco e bordas nítidas", async () => {
    const svg = await qrSvg("https://example.com/v/0123456789ab");
    expect(svg).toContain('viewBox="0 0 93 93"');
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg).toContain('fill="#ffffff"');
    expect(svg).toContain('stroke="#000000"');
  });

  test("reproduz os parâmetros identificados na referência sem máscara personalizada", async () => {
    const url = "https://painel.exemplo.com/c/0123456789ab";
    expect(new TextEncoder().encode(url).length).toBe(41);
    const original = QRCode.create([{ data: new TextEncoder().encode(url), mode: "byte" }], {
      version: 17,
      errorCorrectionLevel: "H",
      maskPattern: 7,
    });
    const png = readPng(await qrDataUrl(url));
    expect(pngModules(png)).toEqual(original.modules.data);
    expect(original.modules.size).toBe(85);
    const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
    expect(decoded.chunks).toHaveLength(1);
    expect(decoded.chunks[0].type).toBe("byte");
    expect(decoded.data).toBe(url);
  });

  test("PNG e SVG de backup mantêm exatamente os mesmos módulos", async () => {
    const url = "https://example.com/r/0123456789ab";
    const png = readPng(await qrDataUrl(url));
    const svg = await qrSvg(url);
    const path = svg.match(/<path stroke="#000000" d="([^"]+)"/)?.[1];
    expect(path).toBeTruthy();
    const vectorData = new Uint8Array(85 * 85);
    let x = 0;
    let y = 0;
    for (const command of path.matchAll(/([Mmh])(-?[\d.]+)(?: (-?[\d.]+))?/g)) {
      const first = Number(command[2]);
      if (command[1] === "M") {
        x = first;
        y = Number(command[3]);
      } else if (command[1] === "m") {
        x += first;
        y += Number(command[3]);
      } else {
        for (let offset = 0; offset < first; offset++) {
          vectorData[(Math.floor(y) - 4) * 85 + x + offset - 4] = 1;
        }
        x += first;
      }
    }
    expect(vectorData).toEqual(pngModules(png));
  });
});
