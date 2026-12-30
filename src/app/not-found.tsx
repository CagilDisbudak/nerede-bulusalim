import Link from "next/link";

export default function NotFound() {
  return (
    <main className="lost">
      <h1>Böyle bir sayfa yok</h1>
      <p className="lead">Adres yanlış yazılmış ya da link yarım kopyalanmış olabilir.</p>
      <Link className="go" href="/">
        Buluşma yeri bul
      </Link>
    </main>
  );
}
