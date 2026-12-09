/** "Fender/Squier" reads "Fender and Squier" in the story eyebrow; a single brand reads as itself. */
export function brandFamilyWords(label: string): string {
  const parts = label.split("/").map((part) => part.trim()).filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? label;
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}
