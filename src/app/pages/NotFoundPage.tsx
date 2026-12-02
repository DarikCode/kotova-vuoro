import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <div className="flex flex-col items-center gap-4 text-center">
        <h1 className="m-0 text-[34px] font-bold tracking-[-0.025em]">404</h1>
        <Button asChild>
          <Link to="/">{t("nav.today")}</Link>
        </Button>
      </div>
    </div>
  );
}
