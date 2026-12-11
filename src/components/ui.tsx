import {
  cloneElement,
  isValidElement,
  useId,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from 'react';
import { X, ArrowRight, Check, Trash2, LoaderCircle } from 'lucide-react';
import { useFlow } from '../state';

export function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? 'modal wide' : 'modal'}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-label={title}
    >
      <div className="modal-inner">
        <header>
          <h2>{title}</h2>
          <button className="icon-button" aria-label="Fermer" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  const id = useId();
  const control = isValidElement<{ 'aria-describedby'?: string }>(children)
    ? cloneElement(children, {
        'aria-labelledby': id + '-label',
        ...(hint
          ? {
              'aria-describedby': [children.props['aria-describedby'], id + '-hint']
                .filter(Boolean)
                .join(' '),
            }
          : {}),
      } as Record<string, string>)
    : children;
  return (
    <label className="field">
      <span id={id + '-label'}>{label}</span>
      {control}
      {hint && <small id={id + '-hint'}>{hint}</small>}
    </label>
  );
}
export function Form({
  children,
  onSubmit,
  submit = 'Enregistrer',
}: {
  children: ReactNode;
  onSubmit: (f: FormData) => Promise<void>;
  submit?: string;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      await onSubmit(f);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={handle}>
      {children}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="button primary form-submit" type="submit" disabled={busy}>
        {busy ? <LoaderCircle className="spin" size={18} /> : <Check size={18} />} {submit}
      </button>
    </form>
  );
}
export const str = (f: FormData, key: string) => String(f.get(key) ?? '').trim();
export const num = (f: FormData, key: string) => Number(f.get(key));
export function CheckButton({ done, onClick, label }: { done: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      className={`check-button ${done ? 'checked' : ''}`}
      onClick={onClick}
    >
      {done && <Check size={17} strokeWidth={2.5} />}
    </button>
  );
}
export function Empty({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-mark">✳</span>
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  );
}
export function SectionTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="section-title">
      <h2>{title}</h2>
      {children}
    </div>
  );
}
export function Pill({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`pill ${className}`}>{children}</span>;
}
export function LinkButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button className="text-button" onClick={onClick}>
      {children}
      <ArrowRight size={16} />
    </button>
  );
}
export function DeleteButton({ name, onDelete }: { name: string; onDelete: () => Promise<void> }) {
  const [show, setShow] = useState(false);
  const { toast } = useFlow();
  return (
    <>
      <button className="icon-button subtle" aria-label={`Supprimer ${name}`} onClick={() => setShow(true)}>
        <Trash2 size={16} />
      </button>
      {show && (
        <Modal title="Retirer cet élément ?" onClose={() => setShow(false)}>
          <p>« {name} » sera retiré de votre espace. Les autres éléments seront conservés.</p>
          <div className="button-row">
            <button className="button" onClick={() => setShow(false)}>
              Annuler
            </button>
            <button
              className="button danger"
              onClick={async () => {
                try {
                  await onDelete();
                  setShow(false);
                } catch {
                  toast('Suppression impossible.');
                }
              }}
            >
              Retirer
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
export function PageHeading({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <header className="page-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="subtitle">{description}</p>
      </div>
      {children}
    </header>
  );
}
