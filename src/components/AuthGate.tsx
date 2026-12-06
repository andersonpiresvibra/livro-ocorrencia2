import React, { useEffect, useRef, useState } from 'react';
import {
  ClipboardCheck,
  LogIn,
  UserPlus,
  Loader2,
  Upload,
  User,
  Trash2,
} from 'lucide-react';
import { UserProfile, UserProfileDBRow } from '../types/report';
import { prepareSquareAvatarBlob } from '../utils/avatarImage';
import { mapDBRowToProfile } from './UserProfileMenu';

interface AuthGateProps {
  onAuthenticated: (profile: UserProfile) => void;
  onContinueAsGuest: () => void;
}

const ROLE_PRESETS = [
  'Líder de Serviço',
  'Sênior',
  'Operador de Pista',
  'Supervisor Operacional',
];

export const AuthGate: React.FC<AuthGateProps> = ({
  onAuthenticated,
  onContinueAsGuest,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nome, setNome] = useState('');
  const [sobrenome, setSobrenome] = useState('');
  const [nomeGuerra, setNomeGuerra] = useState('');
  const [funcao, setFuncao] = useState('');

  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrorMsg('Selecione uma imagem JPG, PNG ou WebP.');
      return;
    }

    setErrorMsg(null);
    const blob = await prepareSquareAvatarBlob(file);
    if (blob.size > 2 * 1024 * 1024) {
      setErrorMsg('A imagem excede o limite de 2 MB.');
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPendingBlob(blob);
    setPreviewUrl(URL.createObjectURL(blob));
  };

  const clearAvatar = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPendingBlob(null);
    setPreviewUrl(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.trim(),
            password,
          }),
        });

        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          setErrorMsg('A rota /api/auth/login não respondeu JSON. Verifique o servidor.');
          return;
        }

        const data = (await res.json().catch(() => ({}))) as {
          user?: UserProfileDBRow;
          error?: string;
        };

        if (!res.ok || !data.user) {
          setErrorMsg(data.error || 'Falha ao entrar.');
          return;
        }

        onAuthenticated(mapDBRowToProfile(data.user));
        return;
      }

      const regRes = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: nome.trim(),
          sobrenome: sobrenome.trim(),
          nomeGuerra: nomeGuerra.trim(),
          funcao: funcao.trim(),
          email: email.trim(),
          password,
        }),
      });

      const regContentType = regRes.headers.get('content-type') || '';
      if (!regContentType.includes('application/json')) {
        setErrorMsg('A rota /api/auth/register não respondeu JSON. Verifique o servidor.');
        return;
      }

      const regData = (await regRes.json().catch(() => ({}))) as {
        user?: UserProfileDBRow;
        error?: string;
      };

      if (!regRes.ok || !regData.user) {
        setErrorMsg(regData.error || 'Falha ao concluir cadastro.');
        return;
      }

      let finalUser = mapDBRowToProfile(regData.user);

      if (pendingBlob) {
        const uploadRes = await fetch('/api/profile/avatar', {
          method: 'POST',
          headers: {
            'Content-Type': pendingBlob.type || 'image/webp',
          },
          body: pendingBlob,
        });

        const uploadData = (await uploadRes.json().catch(() => ({}))) as {
          avatarUrl?: string;
        };

        if (uploadRes.ok && uploadData.avatarUrl) {
          const updateRes = await fetch('/api/profile', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              nome: finalUser.nome,
              sobrenome: finalUser.sobrenome,
              nomeGuerra: finalUser.nomeGuerra,
              email: finalUser.email,
              funcao: finalUser.funcao,
              avatarUrl: uploadData.avatarUrl,
            }),
          });
          const updateData = (await updateRes.json().catch(() => ({}))) as {
            profile?: UserProfileDBRow;
          };
          if (updateRes.ok && updateData.profile) {
            finalUser = mapDBRowToProfile(updateData.profile);
          }
        }
      }

      onAuthenticated(finalUser);
    } catch {
      setErrorMsg('Não foi possível conectar ao servidor.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="bg-emerald-950 text-white px-6 py-5 flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-400 text-emerald-950 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight">
              Livro de Ocorrência Digital
            </h1>
            <p className="text-xs text-emerald-200">
              Identificação e Passagem de Turno
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className={`py-2 text-xs font-bold rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
                mode === 'login'
                  ? 'bg-white text-emerald-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
              }}
              className={`py-2 text-xs font-bold rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
                mode === 'register'
                  ? 'bg-white text-emerald-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Cadastrar
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-medium">
              {errorMsg}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
            {mode === 'register' && (
              <>
                <div className="flex items-center gap-3.5 pb-1">
                  <div className="w-16 h-16 rounded-xl overflow-hidden bg-emerald-950 border-2 border-slate-300 flex items-center justify-center shrink-0">
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt="Avatar selecionado"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-7 h-7 text-amber-300" />
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => void handleFileChange(e)}
                      className="hidden"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-900 text-white rounded-lg transition cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Foto de Perfil
                      </button>
                      {previewUrl && (
                        <button
                          type="button"
                          onClick={clearAvatar}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg border border-red-200 cursor-pointer"
                          title="Remover foto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Opcional (JPG/PNG/WebP até 2 MB, sem Base64).
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Nome
                    </label>
                    <input
                      type="text"
                      required
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      placeholder="André"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Sobrenome
                    </label>
                    <input
                      type="text"
                      value={sobrenome}
                      onChange={(e) => setSobrenome(e.target.value)}
                      placeholder="Santos"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nome de guerra (usado no app)
                  </label>
                  <input
                    type="text"
                    required
                    value={nomeGuerra}
                    onChange={(e) => setNomeGuerra(e.target.value)}
                    placeholder="Ex: Santos"
                    className="w-full px-3 py-2 text-sm font-semibold border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Função
                  </label>
                  <input
                    type="text"
                    value={funcao}
                    onChange={(e) => setFuncao(e.target.value)}
                    placeholder="Ex: Líder de Serviço"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {ROLE_PRESETS.map((role) => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setFuncao(role)}
                        className="text-[11px] px-2 py-0.5 rounded bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-800 border border-slate-200 transition cursor-pointer"
                      >
                        {role}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                E-mail
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="usuario@empresa.com"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Senha
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl font-bold text-sm bg-amber-400 hover:bg-amber-300 text-emerald-950 transition cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2 mt-2"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : mode === 'login' ? (
                <LogIn className="w-4 h-4" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              <span>
                {submitting
                  ? 'Processando...'
                  : mode === 'login'
                    ? 'Entrar no Livro'
                    : 'Concluir Cadastro'}
              </span>
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200" />
            <span className="shrink-0 mx-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              ou
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onContinueAsGuest}
              className="w-full py-2.5 px-4 rounded-xl font-semibold text-sm bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 transition cursor-pointer flex items-center justify-center gap-2"
            >
              <User className="w-4 h-4 text-emerald-700" />
              <span>Entrar como Convidado</span>
            </button>
            <p className="text-[11px] text-center text-slate-500">
              Preencha, imprima ou envie relatórios no WhatsApp sem cadastro.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
