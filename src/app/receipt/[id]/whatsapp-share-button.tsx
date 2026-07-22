"use client";

import { createElement } from "react";

export default function WhatsAppShareButton({
  customerPhone,
  invoiceNumber,
  total,
}: {
  customerPhone?: string | null;
  invoiceNumber: string;
  total: number;
}) {
  const pageUrl = typeof window !== "undefined" ? window.location.href : "";

  const messageText =
    "Here is your invoice " +
    invoiceNumber +
    " for Rs. " +
    total.toFixed(2) +
    ". View it here: " +
    pageUrl;

  const encodedMessage = encodeURIComponent(messageText);

  const digitsOnly = customerPhone ? customerPhone.replace(/[^0-9]/g, "") : "";

  const whatsappUrl = digitsOnly
    ? "https://wa.me/91" + digitsOnly + "?text=" + encodedMessage
    : "https://wa.me/?text=" + encodedMessage;

  return createElement(
    "a",
    {
      href: whatsappUrl,
      target: "_blank",
      rel: "noopener noreferrer",
      className: "bg-green-600 text-white rounded-lg px-4 py-2 text-sm font-medium",
    },
    "Share on WhatsApp"
  );
}