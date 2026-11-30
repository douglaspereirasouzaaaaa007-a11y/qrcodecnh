import QRCode from "qrcode";

/**
 * Parâmetros recuperados da imagem de referência: versão 17, H, máscara 7 e
 * um único segmento byte. A escala inteira mantém os módulos nítidos e a
 * margem de quatro módulos preserva a área livre para leitura.
 */
export const QR_OPTIONS = {
  version: 17,
  errorCorrectionLevel: "H" as const,
  maskPattern: 7 as const,
  margin: 4,
  scale: 10,
  color: { dark: "#000000", light: "#ffffff" },
};

export const QR_IMAGE_SIZE =
  (17 + 4 * QR_OPTIONS.version + 2 * QR_OPTIONS.margin) * QR_OPTIONS.scale;

function encoding(url: string) {
  const segments = [{ data: new TextEncoder().encode(url), mode: "byte" as const }];
  const minimum = QRCode.create(segments, {
    errorCorrectionLevel: QR_OPTIONS.errorCorrectionLevel,
    maskPattern: QR_OPTIONS.maskPattern,
  }).version;
  // Links excepcionalmente longos podem exigir uma matriz maior. Nunca cortar,
  // preencher ou modificar a URL para forçá-la a caber na versão de referência.
  const options = { ...QR_OPTIONS, version: Math.max(QR_OPTIONS.version, minimum) };
  return { segments, options };
}

export async function qrDataUrl(url: string): Promise<string> {
  const { segments, options } = encoding(url);
  return QRCode.toDataURL(segments, options);
}

export async function qrSvg(url: string): Promise<string> {
  const { segments, options } = encoding(url);
  return QRCode.toString(segments, {
    ...options,
    width: (17 + 4 * options.version + 2 * options.margin) * options.scale,
    type: "svg",
  });
}
