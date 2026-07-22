"use client";

export default function WhatsAppShareButton({
  customerPhone,
  invoiceNumber,
  total,
  shopName,
}: {
  customerPhone?: string | null;
  invoiceNumber: string;
  total: number;
  shopName: string;
}) {
  const message = encodeURIComponent(
    `Hi! Here's your invoice ${invoiceNumber} from ${shopName} for ₹${total.toFixed(2)}.\n\nView it here: ${
      typeof window !== "undefined" ? window.location.href : ""
    }`
  );

  const phone = customerPhone ? customerPhone.replace(/\D/g, "") : "";
  const url = phone
    ? `https://wa.me/91${phone}?text=${message}`
    : `https://wa.me/?text=${message}`;

  return (
    
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="bg-green-600 text-white rounded-lg px-4 py-2 text-sm font-medium"
    >
      Share on WhatsApp
    </a>
  );
}