import { useState, type FormEvent } from 'react';
import { ArrowLeft, LogIn, Sparkles, UserPlus } from 'lucide-react';
import type { ActiveSession, AvatarId } from '../types/gamification';
import { loginAccount, registerAccount } from '../services/auth';
import { AVATAR_OPTIONS, AvatarBadge } from '../components/AvatarBadge';

interface AuthScreenProps {
  initialMode?: 'login' | 'register';
  onSuccess: (session: ActiveSession) => void;
  onCancel: () => void;
}

export function AuthScreen({
  initialMode = 'register',
  onSuccess,
  onCancel,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [avatar, setAvatar] = useState<AvatarId>('bus');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res =
        mode === 'register'
          ? await registerAccount({ name, email, password, avatar })
          : await loginAccount({ email, password });

      if (!res.ok) {
        setError(res.error);
        return;
      }
      onSuccess(res.session);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col px-5 lg:px-10 py-6 lg:py-8 w-full max-w-[540px] mx-auto animate-step-in">
      <div className="flex items-center justify-between gap-3 mb-5">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Volver atrás"
          className="btn-tactile-gray inline-flex items-center justify-center w-10 h-10 rounded-2xl cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5 text-[#18202C]" />
        </button>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#FDECEE] text-[#D61F2C] text-xs font-bold">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Pase de Ruta</span>
        </span>
      </div>

      <div className="mb-5">
        <h1 className="font-display text-2xl lg:text-3xl font-extrabold text-[#18202C] tracking-tight">
          {mode === 'register' ? 'Crea tu cuenta de viajero' : 'Inicia sesión'}
        </h1>
        <p className="mt-1 text-xs lg:text-sm text-[#526071]">
          {mode === 'register'
            ? 'Guarda tu nivel, racha de días, líneas coleccionadas y misiones en este dispositivo.'
            : 'Vuelve a tu Pase de Ruta y sigue sumando XP en cada viaje.'}
        </p>
      </div>

      {/* Mode switch */}
      <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-[#E6EBF1] border border-[#D3DAE3] mb-5">
        <button
          type="button"
          onClick={() => {
            setMode('register');
            setError(null);
          }}
          className={`py-2 px-3 rounded-xl font-display font-bold text-xs cursor-pointer ${
            mode === 'register'
              ? 'bg-white text-[#D61F2C] shadow-sm border border-[#D8DEE6]'
              : 'text-[#526071]'
          }`}
        >
          Crear cuenta
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setError(null);
          }}
          className={`py-2 px-3 rounded-xl font-display font-bold text-xs cursor-pointer ${
            mode === 'login'
              ? 'bg-white text-[#D61F2C] shadow-sm border border-[#D8DEE6]'
              : 'text-[#526071]'
          }`}
        >
          Ya tengo cuenta
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === 'register' && (
          <>
            <div>
              <label className="block text-xs font-bold text-[#18202C] mb-1.5">
                Tu nombre o apodo
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Seba"
                required
                className="w-full px-4 py-3 rounded-2xl bg-white border-2 border-[#D3DAE3] focus:border-[#D61F2C] focus:outline-none text-sm font-medium text-[#18202C]"
              />
            </div>

            <div>
              <span className="block text-xs font-bold text-[#18202C] mb-2">
                Elige tu avatar
              </span>
              <div className="grid grid-cols-3 gap-2">
                {AVATAR_OPTIONS.map((opt) => {
                  const selected = avatar === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAvatar(opt.id)}
                      className={`p-2.5 rounded-2xl flex flex-col items-center gap-1.5 cursor-pointer ${
                        selected
                          ? 'card-tactile-selected'
                          : 'card-tactile card-tactile-interactive'
                      }`}
                    >
                      <AvatarBadge avatar={opt.id} size="sm" />
                      <span className="text-[11px] font-bold text-[#18202C]">
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        <div>
          <label className="block text-xs font-bold text-[#18202C] mb-1.5">
            Correo
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tu.nombre@correo.cl"
            required
            className="w-full px-4 py-3 rounded-2xl bg-white border-2 border-[#D3DAE3] focus:border-[#D61F2C] focus:outline-none text-sm font-medium text-[#18202C]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#18202C] mb-1.5">
            Contraseña
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Mínimo 4 caracteres"
            required
            className="w-full px-4 py-3 rounded-2xl bg-white border-2 border-[#D3DAE3] focus:border-[#D61F2C] focus:outline-none text-sm font-medium text-[#18202C]"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-2xl bg-[#FDECEE] border-2 border-[#D61F2C]/40 text-xs font-bold text-[#D61F2C]"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="btn-tactile-red w-full py-3.5 px-5 rounded-2xl font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          {mode === 'register' ? (
            <>
              <UserPlus className="w-4 h-4" />
              <span>Crear cuenta y guardar XP</span>
            </>
          ) : (
            <>
              <LogIn className="w-4 h-4" />
              <span>Entrar a mi cuenta</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onCancel}
          className="btn-tactile-gray w-full py-3 px-4 rounded-2xl font-display font-bold text-xs text-[#526071] cursor-pointer"
        >
          Seguir como invitado
        </button>
      </form>
    </div>
  );
}
