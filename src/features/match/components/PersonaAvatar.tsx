import Image from "next/image";
import { personaImageFor } from "../config/personaImages.mjs";

export function PersonaAvatar({ genreKey, characterStyle, className = "", priority = false, sizes = "(max-width: 540px) 100px, 120px" }: { genreKey?: string | null; characterStyle?: string | null; className?: string; priority?: boolean; sizes?: string }) {
  const image = personaImageFor(genreKey, "sd", characterStyle ?? "base");
  return <span className={`wm-persona-avatar ${className}`}><Image src={image.src} alt={image.alt} width={180} height={180} sizes={sizes} priority={priority} /></span>;
}
