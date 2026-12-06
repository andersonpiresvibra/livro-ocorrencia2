import React, { useEffect, useRef, useState } from 'react';
import {
  User,
  Pencil,
  Mail,
  Briefcase,
  Shield,
  Upload,
  Trash2,
  X,
  Loader2,
  Check,
  ChevronDown,
  LogOut,
} from 'lucide-react';
import { UserProfile, UserProfileDBRow } from '../types/report';
import { prepareSquareAvatarBlob } from '../utils/avatarImage';

interface UserProfileMenuProps {
  profile: UserProfile | null;
  loading: boolean;
  isGuest?: boolean;
  onProfileSaved: (updated: UserProfile) => void;
  onApplyCallsignToShift: (profile: UserProfile) => void;
  onSwitchToAuth?: () => void;
  onLogout: () => Promise<void>;
  onError: (msg: string) => void;
}

const ROLE_PRESETS = [
  'Líder de Serviço',
  'Sênior',
  'Operador de Pista',
  'Supervisor Operacional',
];

function getInitials(profile: UserProfile | null): string {
  if (!profile) return '';
  const first = profile.nome.trim().charAt(0);
  const second = profile.sobrenome.trim().charAt(0);
  const combined = `${first}${second}`.toUpperCase();
  if (combined) return combined;
  return profile.nomeGuerra.trim().slice(0, 2).toUpperCase();
}

export function mapDBRowToProfile(row: UserProfileDBRow): UserProfile {
  return {
    id: row.id,
    nome: row.nome || '',
    sobrenome: row.sobrenome || '',
    nomeGuerra: row.nome_guerra || '',
    email: row.email || '',
    funcao: row.funcao || '',
    avatarUrl: row.avatar_url || '',
  };
}

export const UserProfileMenu: React.FC<UserProfileMenuProps> = ({
  profile,
  loading,
  isGuest = false,
  onProfileSaved,
  onApplyCallsignToShift,
  onSwitchToAuth,
  onLogout,
  onError,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [imgLoadFailed, setImgLoadFailed] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [draft, setDraft] = useState<UserProfile>({
    nome: '',
    sobrenome: '',
    nomeGuerra: '',
    email: '',
    funcao: '',
    avatarUrl: '',
  });
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setImgLoadFailed(false);
  }, [profile?.avatarUrl]);

  useEffect(() => {
    if (!isExpanded) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsExpanded(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsExpanded(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isExpanded]);

  useEffect(() => {
    return () => {
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
      }
    };
  }, [previewObjectUrl]);

  const openEditModal = () => {
    setIsExpanded(false);
    setModalError(null);
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      setPreviewObjectUrl(null);
    }
    setPendingBlob(null);
    setDraft({
      id: profile?.id,
      nome: profile?.nome || '',
      sobrenome: profile?.sobrenome || '',
      nomeGuerra: profile?.nomeGuerra || '',
      email: profile?.email || '',
      funcao: profile?.funcao || '',
      avatarUrl: profile?.avatarUrl || '',
    });
    setIsEditOpen(true);
  };

  const closeEditModal = () => {
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      setPreviewObjectUrl(null);
    }
    setPendingBlob(null);
    setModalError(null);
    setIsEditOpen(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setModalError('Selecione uma imagem no formato JPG, PNG ou WebP.');
      return;
    }

    setModalError(null);
    const processedBlob = await prepareSquareAvatarBlob(file);
    if (processedBlob.size > 2 * 1024 * 1024) {
      setModalError('A imagem ultrapassa o limite de 2 MB após otimização.');
      return;
    }

    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
    }
    const localUrl = URL.createObjectURL(processedBlob);
    setPendingBlob(processedBlob);
    setPreviewObjectUrl(localUrl);
  };

  const handleRemoveAvatar = () => {
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      setPreviewObjectUrl(null);
    }
    setPendingBlob(null);
    setDraft((prev) => ({ ...prev, avatarUrl: '' }));
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    if (!draft.nome.trim() && !draft.nomeGuerra.trim()) {
      setModalError('Informe o nome ou o nome de guerra do usuário.');
      return;
    }

    setSaving(true);
    try {
      let finalAvatarUrl = draft.avatarUrl.trim();

      if (pendingBlob) {
        const uploadRes = await fetch('/api/profile/avatar', {
          method: 'POST',
          headers: {
            'Content-Type': pendingBlob.type || 'image/webp',
          },
          body: pendingBlob,
        });

        const uploadContentType = uploadRes.headers.get('content-type') || '';
        if (!uploadContentType.includes('application/json')) {
          setModalError('Erro ao enviar foto: rota da API indisponível.');
          return;
        }

        const uploadData = (await uploadRes.json().catch(() => ({}))) as {
          avatarUrl?: string;
          error?: string;
        };

        if (!uploadRes.ok || !uploadData.avatarUrl) {
          setModalError(uploadData.error || 'Falha ao salvar a foto de perfil.');
          return;
        }

        finalAvatarUrl = uploadData.avatarUrl;
      }

      const saveRes = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: draft.nome.trim(),
          sobrenome: draft.sobrenome.trim(),
          nomeGuerra: draft.nomeGuerra.trim(),
          email: draft.email.trim(),
          funcao: draft.funcao.trim(),
          avatarUrl: finalAvatarUrl,
        }),
      });

      const saveContentType = saveRes.headers.get('content-type') || '';
      if (!saveContentType.includes('application/json')) {
        setModalError('A rota /api/profile não retornou JSON.');
        return;
      }

      const saveData = (await saveRes.json().catch(() => ({}))) as {
        profile?: UserProfileDBRow;
        error?: string;
      };

      if (!saveRes.ok || !saveData.profile) {
        setModalError(saveData.error || 'Falha ao salvar dados do usuário.');
        return;
      }

      const savedProfile = mapDBRowToProfile(saveData.profile);
      onProfileSaved(savedProfile);
      closeEditModal();
    } catch {
      const msg = 'Não foi possível conectar ao servidor para salvar o perfil.';
      setModalError(msg);
      onError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleLogoutClick = async () => {
    setLoggingOut(true);
    try {
      await onLogout();
      setIsExpanded(false);
    } finally {
      setLoggingOut(false);
    }
  };

  const initials = getInitials(profile);
  const fullName = [profile?.nome, profile?.sobrenome].filter(Boolean).join(' ').trim();
  const displayLabel =
    profile?.nomeGuerra.trim() || profile?.nome.trim() || 'Perfil';
  const activePreviewSrc = previewObjectUrl || draft.avatarUrl;

  return (
    <>
      <div className="relative" ref={containerRef}>
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          aria-label="Abrir perfil do usuário"
          className="inline-flex items-center gap-2 pl-1 pr-2 py-1 rounded-xl bg-emerald-900/90 hover:bg-emerald-800 border border-emerald-700 transition cursor-pointer"
        >
          <span className="w-8 h-8 rounded-lg overflow-hidden bg-emerald-950 border border-amber-400/70 flex items-center justify-center text-xs font-bold text-amber-300 shrink-0">
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
            ) : profile?.avatarUrl && !imgLoadFailed ? (
              <img
                src={profile.avatarUrl}
                alt={displayLabel}
                referrerPolicy="no-referrer"
                onError={() => setImgLoadFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : initials ? (
              <span>{initials}</span>
            ) : (
              <User className="w-4 h-4 text-amber-300" />
            )}
          </span>

          <span className="hidden md:inline text-xs font-semibold text-emerald-50 max-w-28 truncate whitespace-nowrap">
            {displayLabel}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-emerald-300 transition-transform ${
              isExpanded ? 'rotate-180' : ''
            }`}
          />
        </button>

        {isExpanded && (
          <div className="absolute right-0 mt-2 w-80 bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-50">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-start gap-3">
              <div className="w-16 h-16 rounded-xl overflow-hidden bg-emerald-950 border-2 border-amber-400 flex items-center justify-center text-lg font-bold text-amber-300 shrink-0">
                {profile?.avatarUrl && !imgLoadFailed ? (
                  <img
                    src={profile.avatarUrl}
                    alt={displayLabel}
                    referrerPolicy="no-referrer"
                    onError={() => setImgLoadFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : initials ? (
                  <span>{initials}</span>
                ) : (
                  <User className="w-7 h-7 text-amber-300" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {fullName || 'Usuário não cadastrado'}
                </p>
                {profile?.nomeGuerra ? (
                  <p className="text-xs font-semibold text-emerald-800 mt-0.5 truncate">
                    Nome de guerra: {profile.nomeGuerra}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500 mt-0.5">
                    Defina seu nome de guerra para usar nos turnos
                  </p>
                )}
                {profile?.funcao && (
                  <p className="text-xs text-slate-600 mt-0.5 truncate">
                    {profile.funcao}
                  </p>
                )}
              </div>
            </div>

            <div className="p-4 space-y-2.5 text-xs">
              <div className="flex items-center gap-2 text-slate-700">
                <Shield className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="text-slate-500">Nome de guerra:</span>
                <span className="font-semibold text-slate-900 truncate">
                  {profile?.nomeGuerra || 'Não informado'}
                </span>
              </div>

              <div className="flex items-center gap-2 text-slate-700">
                <Briefcase className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="text-slate-500">Função:</span>
                <span className="font-medium text-slate-900 truncate">
                  {profile?.funcao || 'Não informada'}
                </span>
              </div>

              <div className="flex items-center gap-2 text-slate-700">
                <Mail className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="text-slate-500">E-mail:</span>
                <span className="font-medium text-slate-900 truncate">
                  {profile?.email || 'Não informado'}
                </span>
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 space-y-2">
              {isGuest ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsExpanded(false);
                    onSwitchToAuth?.();
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg transition cursor-pointer"
                >
                  <User className="w-3.5 h-3.5" />
                  Entrar ou Cadastrar Conta
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={openEditModal}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg transition cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Editar Perfil
                  </button>

                  {profile?.nomeGuerra && (
                    <button
                      type="button"
                      onClick={() => {
                        onApplyCallsignToShift(profile);
                        setIsExpanded(false);
                      }}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-emerald-950 rounded-lg transition cursor-pointer"
                      title="Preencher este nome de guerra no relatório atual"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Usar no Turno
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={loggingOut}
                onClick={() => void handleLogoutClick()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white hover:bg-red-50 text-red-700 border border-red-200 rounded-lg transition cursor-pointer disabled:opacity-60"
              >
                {loggingOut ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <LogOut className="w-3.5 h-3.5" />
                )}
                <span>
                  {loggingOut
                    ? 'Saindo...'
                    : isGuest
                      ? 'Sair do Modo Convidado'
                      : 'Sair (Logout)'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {isEditOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 no-print">
          <div className="bg-white text-slate-900 w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Dados do Usuário
                </h2>
                <p className="text-xs text-slate-500">
                  O Nome de guerra é aplicado automaticamente nos relatórios de turno.
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitProfile(e)} className="p-6 space-y-4">
              {modalError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-medium">
                  {modalError}
                </div>
              )}

              <div className="flex items-center gap-4">
                <div className="w-24 h-24 rounded-xl overflow-hidden bg-emerald-950 border-2 border-slate-300 flex items-center justify-center text-2xl font-bold text-amber-300 shrink-0">
                  {activePreviewSrc ? (
                    <img
                      src={activePreviewSrc}
                      alt="Prévia do avatar"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-9 h-9 text-amber-300" />
                  )}
                </div>

                <div className="space-y-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleFileChange(e)}
                    className="hidden"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-900 text-white rounded-lg transition cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Inserir Foto
                    </button>

                    {activePreviewSrc && (
                      <button
                        type="button"
                        onClick={handleRemoveAvatar}
                        className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 border border-red-200 rounded-lg transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remover
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    JPG, PNG ou WebP até 2 MB. Salvo no Supabase Storage sem Base64.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nome
                  </label>
                  <input
                    type="text"
                    value={draft.nome}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, nome: e.target.value }))
                    }
                    placeholder="Ex: André"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Sobrenome
                  </label>
                  <input
                    type="text"
                    value={draft.sobrenome}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, sobrenome: e.target.value }))
                    }
                    placeholder="Ex: Santos"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nome de guerra (usado no app)
                  </label>
                  <input
                    type="text"
                    value={draft.nomeGuerra}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, nomeGuerra: e.target.value }))
                    }
                    placeholder="Ex: Santos"
                    className="w-full px-3 py-2 text-sm font-semibold border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    E-mail
                  </label>
                  <input
                    type="email"
                    required
                    value={draft.email}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, email: e.target.value }))
                    }
                    placeholder="usuario@empresa.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Função do Usuário
                </label>
                <input
                  type="text"
                  value={draft.funcao}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, funcao: e.target.value }))
                  }
                  placeholder="Ex: Líder de Serviço"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {ROLE_PRESETS.map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, funcao: role }))}
                      className="text-[11px] px-2 py-0.5 rounded bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-800 border border-slate-200 transition cursor-pointer"
                    >
                      {role}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={closeEditModal}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-amber-400 hover:bg-amber-300 text-emerald-950 rounded-lg transition cursor-pointer disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>{saving ? 'Salvando...' : 'Salvar Perfil'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
