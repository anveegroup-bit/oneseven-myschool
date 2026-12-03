/** WhatsApp (wa.me) number from an Indian mobile written any common way; null if not a mobile. */
export function waNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const plus = phone.trim().startsWith("+");
  let d = phone.replace(/\D/g, "");
  if (plus) return d.length >= 8 && d.length <= 15 ? d : null;
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = "91" + d.slice(1);
  else if (d.length === 10) d = "91" + d;
  if (d.startsWith("91")) return d.length === 12 && /^91[6-9]/.test(d) ? d : null;
  return d.length >= 8 && d.length <= 15 ? d : null;
}

export function whatsappLink(phone: string | null | undefined, text: string): string | null {
  const n = waNumber(phone);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null;
}
