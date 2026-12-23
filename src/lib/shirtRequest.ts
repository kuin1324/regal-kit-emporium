export function validateRequestPhoto(file: Pick<File, "size" | "type"> | null): string | null {
  if (!file || file.size === 0) return "Add a shirt photo before sending your request.";
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return "Use a JPG, PNG or WebP photo.";
  if (file.size > 5 * 1024 * 1024) return "Your photo must be 5 MB or smaller.";
  return null;
}
