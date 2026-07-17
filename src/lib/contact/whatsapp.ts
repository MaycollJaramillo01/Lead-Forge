import { normalizePhone } from "@/lib/normalize";

export type WhatsAppRegistrationStatus = "unknown";

export interface WhatsAppNumberInspection {
  formatValid: boolean;
  e164: string | null;
  waMeUrl: string | null;
  registrationStatus: WhatsAppRegistrationStatus;
  registrationReason: string;
}

/**
 * Validates the phone format and builds a click-to-chat URL.
 *
 * wa.me does not expose whether a number is registered with WhatsApp. That
 * status can only be confirmed later from an official WhatsApp Business
 * Platform delivery event.
 */
export function inspectWhatsAppNumber(
  raw: string | null | undefined,
): WhatsAppNumberInspection {
  const e164 = normalizePhone(raw);
  if (!e164) {
    return {
      formatValid: false,
      e164: null,
      waMeUrl: null,
      registrationStatus: "unknown",
      registrationReason: "El teléfono no tiene un formato internacional válido.",
    };
  }

  return {
    formatValid: true,
    e164,
    waMeUrl: `https://wa.me/${e164.replace(/\D/g, "")}`,
    registrationStatus: "unknown",
    registrationReason:
      "wa.me abre el chat, pero no confirma que la cuenta exista. La confirmación requiere un estado de entrega oficial de WhatsApp Business Platform.",
  };
}
