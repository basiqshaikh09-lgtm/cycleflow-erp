"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2, Pencil } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";
import { deleteEmployee } from "@/services/employee.service";

export default function EmployeeRowActions({
  employeeId,
  employeeName,
  canDelete,
}: {
  employeeId: string;
  employeeName: string;
  canDelete: boolean;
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
    <div className="flex items-center gap-3">
      <Link href={`/employees/${employeeId}/edit`} className="text-slate-500 hover:text-black" title="Edit">
        <Pencil size={16} />
      </Link>
      {canDelete && (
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
      )}
    </div>
  );
}