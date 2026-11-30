import { useI18n } from "@/i18n/useI18n";
import type { Skill } from "@/lib/types";

export function useSkillText() {
  const { t } = useI18n();
  return (skills: Skill[]) => skills.map((s) => t(`skill.${s}`)).join(", ");
}
