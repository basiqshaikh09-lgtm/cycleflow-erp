"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";
import { deleteEmployee } from "@/services/employee.service";

export default function EmployeeRowActions({
  employeeId,
  employeeName,
}: {
  employeeId: string;
  employeeName: string;
}) {
  const router = useRouter();

  async function handleDelete() {
    const { error } = await deleteEmployee(employeeId);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success(`${employeeName} removed.`);
    router.refresh();
  }

  return (
    <ConfirmDialog
      trigger={
        <button className="text-red-600 hover:text-red-800">
          <Trash2 size={16} />
        </button>
      }
      title="Remove this employee?"
      description={`This will permanently remove "${employeeName}" from your team.`}
      confirmLabel="Remove"
      onConfirm={handleDelete}
    />
  );
}