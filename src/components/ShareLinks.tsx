import { type ReactNode, useState } from "react";

type Props = { /** WhatsApp mesajında linkin önündeki yazı. */ text: string; link: string; soft?: boolean; children?: ReactNode };

/** Bir linki WhatsApp'tan gönderir ya da kopyalar. */
export function ShareLinks({ text, link, soft, children }: Props) {
  const [state, setState] = useState<"" | "copied" | "failed">("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setState("copied");
      setTimeout(() => setState(""), 2500);
    } catch {
      setState("failed");
    }
  };
  return (
    <>
      <div className="share">
        <a className={soft ? "soft" : "go"} href={`https://wa.me/?text=${encodeURIComponent(`${text} ${link}`)}`} target="_blank" rel="noreferrer">
          WhatsApp’ta paylaş
        </a>
        <button type="button" onClick={copy}>
          {state === "copied" ? "Kopyalandı" : "Linki kopyala"}
        </button>
        {children}
      </div>
      {state === "failed" && (
        <p className="note" role="alert">
          Link kopyalanamadı. WhatsApp’ta paylaşmayı deneyebilirsin.
        </p>
      )}
    </>
  );
}
