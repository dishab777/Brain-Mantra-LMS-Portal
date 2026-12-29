
export type ResourceLink = {
  id: string; title: string | null; file_name: string; description: string | null; mime_type: string;
};

export function ResourceLinks({ files }: { files: ResourceLink[] }) {
  if (!files.length) return null;
  return <ul className="my-4 space-y-3">
    {files.map(file => <li key={file.id} className="rounded-lg border p-3">
      <p className="break-words font-semibold">{file.title || file.file_name}</p>
      {file.description && <p className="whitespace-pre-wrap break-words text-sm">{file.description}</p>}
      <div className="mt-2 flex flex-wrap gap-4 text-sm font-semibold text-orange-800">
        <a href={"/resources/" + file.id} className="underline">Download</a>
        {["application/pdf", "image/jpeg", "image/png"].includes(file.mime_type) &&
          <a href={"/resources/" + file.id + "?preview"} target="_blank" rel="noreferrer" className="underline">Preview</a>}
      </div>
    </li>)}
  </ul>;
}
