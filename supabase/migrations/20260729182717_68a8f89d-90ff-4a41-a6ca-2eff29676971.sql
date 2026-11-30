CREATE TYPE public.app_role AS ENUM ('owner');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

CREATE POLICY "users read own roles" ON public.user_roles
  FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.handle_new_user_owner()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'owner') THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'owner');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_owner
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_owner();

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TABLE public.cnh_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_code text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text, '-', ''),
  foto_url text,
  nome text NOT NULL DEFAULT '',
  nome_civil text NOT NULL DEFAULT '',
  doc_identidade text NOT NULL DEFAULT '',
  cpf text NOT NULL DEFAULT '',
  data_nascimento text NOT NULL DEFAULT '',
  filiacao_pai text NOT NULL DEFAULT '',
  filiacao_mae text NOT NULL DEFAULT '',
  permissao text NOT NULL DEFAULT '',
  acc text NOT NULL DEFAULT '',
  cat_hab text NOT NULL DEFAULT '',
  nro_registro text NOT NULL DEFAULT '',
  validade text NOT NULL DEFAULT '',
  primeira_habilitacao text NOT NULL DEFAULT '',
  observacoes text NOT NULL DEFAULT '',
  local text NOT NULL DEFAULT '',
  uf text NOT NULL DEFAULT '',
  data_emissao text NOT NULL DEFAULT '',
  numero_validacao_cnh text NOT NULL DEFAULT '',
  numero_formulario_renach text NOT NULL DEFAULT '',
  origem text NOT NULL DEFAULT 'painel',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cnh_records TO authenticated;
GRANT SELECT ON public.cnh_records TO anon;
GRANT ALL ON public.cnh_records TO service_role;
ALTER TABLE public.cnh_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public can read cnh records" ON public.cnh_records
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "owner manages cnh records" ON public.cnh_records
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'owner'))
  WITH CHECK (public.has_role(auth.uid(), 'owner'));

CREATE TRIGGER cnh_records_updated_at BEFORE UPDATE ON public.cnh_records
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX cnh_records_created_at_idx ON public.cnh_records (created_at DESC);

CREATE TABLE public.api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'Chave',
  key_prefix text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  revoked boolean NOT NULL DEFAULT false,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.api_keys TO authenticated;
GRANT ALL ON public.api_keys TO service_role;
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner manages api keys" ON public.api_keys
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'owner'))
  WITH CHECK (public.has_role(auth.uid(), 'owner'));