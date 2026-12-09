/**
 * Tautan unduh berkas ekspor. Unduhan lewat tautan biasa (cookie sesi, metode GET) sehingga
 * berkas besar tidak dimuat ke memori peramban; server mencatat audit setiap unduhan.
 */
export function ExportButton({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} download className="inline-flex min-h-11 items-center rounded border border-blue-800 px-3 text-blue-900 hover:bg-blue-50">
      {label}
    </a>
  );
}
