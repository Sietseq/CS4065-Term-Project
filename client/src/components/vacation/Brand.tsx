import { ORGANIZATION_NAME } from "@contoso/shared";
import { Icon } from "./Icon";

export function Brand({ dark = false }: { dark?: boolean }) {
  return (
    <div className={"brand " + (dark ? "brand-dark" : "")}>
      <span className="brand-mark"><Icon name="grid" size={23} /></span>
      <span>{ORGANIZATION_NAME}<small>People & workplace</small></span>
    </div>
  );
}
