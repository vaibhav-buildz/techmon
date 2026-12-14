const formats = {
  image: { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif" },
  video: { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" },
  audio: { "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/wav": "wav" },
  document: {
    "application/pdf": "pdf",
    "text/plain": "txt",
    "text/csv": "csv",
    "application/msword": "doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/vnd.ms-excel": "xls",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    "application/vnd.ms-powerpoint": "ppt",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  },
} satisfies Record<string, Record<string, string>>;

export type MessageFileKind = keyof typeof formats;
export const documentAccept = Object.keys(formats.document).join(",");

export function messageFileFormat(file: Blob, kind: MessageFileKind) {
  const mime = file.type.split(";")[0].trim().toLowerCase();
  const supported: Record<string, string> = formats[kind];
  const extension = Object.hasOwn(supported, mime) ? supported[mime] : null;
  if (!extension) return { error: "This attachment format is not supported." } as const;
  if (!file.size) return { error: "This attachment is empty." } as const;
  if (file.size > 50 * 1024 * 1024) return { error: "Attachments must be 50 MiB or smaller." } as const;
  // Documents are downloaded via signed URLs. Never serve their MIME type inline.
  return { extension, contentType: kind === "document" ? "application/octet-stream" : mime } as const;
}
