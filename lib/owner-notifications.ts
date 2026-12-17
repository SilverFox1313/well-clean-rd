import { formatIsoDateShort } from '@/lib/quote-logic';
import { sanitizeSingleLine } from '@/lib/sanitize';
import type { AppointmentRecord } from '@/types/wellclean';

const DEFAULT_SITE_URL = 'https://www.somoswellcleanrd.com';
const TELEGRAM_TIMEOUT_MS = 4500;

function escapeTelegramHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolveAdminPanelUrl(): string {
  const candidates = [process.env.APP_URL, process.env.NEXT_PUBLIC_SITE_URL];
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return `${parsed.origin}/admin`;
      }
    } catch {
      // Ignora URL inválida en entorno y continúa con el siguiente candidato
    }
  }
  return `${DEFAULT_SITE_URL}/admin`;
}

export async function notifyOwnerNewAppointment(
  appointment: AppointmentRecord
): Promise<void> {
  if (typeof window !== 'undefined') return;

  const botToken = (process.env.TELEGRAM_BOT_TOKEN ?? '').trim();
  const chatId = (process.env.TELEGRAM_CHAT_ID ?? '').trim();

  if (!botToken || !chatId) {
    console.warn(
      '[owner-notifications] Faltan variables de entorno (TELEGRAM_BOT_TOKEN o TELEGRAM_CHAT_ID); se omite la notificación por Telegram.'
    );
    return;
  }

  const clientName =
    sanitizeSingleLine(appointment.clientName, 100) || 'Cliente Web';
  const clientPhone =
    sanitizeSingleLine(appointment.clientPhone, 30) || 'No proporcionado';
  const serviceSummary = [
    sanitizeSingleLine(appointment.serviceName, 140),
    sanitizeSingleLine(appointment.sizeLabel, 140),
    appointment.quantity > 1 ? `Cant. ${appointment.quantity}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const dateDisplay =
    formatIsoDateShort(appointment.dateIso) || appointment.dateIso;
  const slotDisplay =
    sanitizeSingleLine(appointment.timeLabel, 24) || 'Horario por coordinar';
  const estimatedDisplay =
    sanitizeSingleLine(appointment.estimatedDisplay, 120) ||
    'Cotización por confirmar';
  const adminUrl = resolveAdminPanelUrl();

  const text = [
    '<b>Nueva cita pendiente en Well Clean RD</b>',
    '',
    `<b>Cliente:</b> ${escapeTelegramHtml(clientName)}`,
    `<b>Teléfono:</b> ${escapeTelegramHtml(clientPhone)}`,
    `<b>Servicio:</b> ${escapeTelegramHtml(serviceSummary)}`,
    `<b>Fecha:</b> ${escapeTelegramHtml(dateDisplay)}`,
    `<b>Bloque horario:</b> ${escapeTelegramHtml(slotDisplay)}`,
    `<b>Estimado:</b> ${escapeTelegramHtml(estimatedDisplay)}`,
    '',
    `<a href="${escapeTelegramHtml(adminUrl)}">Revisar cita en /admin</a>`,
  ].join('\n');

  if (/[\s/?#@]/.test(botToken)) {
    console.warn(
      '[owner-notifications] TELEGRAM_BOT_TOKEN contiene caracteres inválidos; se omite la notificación.'
    );
    return;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TELEGRAM_TIMEOUT_MS);

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      console.warn(
        `[owner-notifications] Telegram respondió con estado no exitoso (HTTP ${res.status}).`
      );
    }
  } catch (err) {
    console.warn(
      '[owner-notifications] No se pudo completar el envío por Telegram:',
      err instanceof Error ? err.name : 'Error de red o timeout'
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
