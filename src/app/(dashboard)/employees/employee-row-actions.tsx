"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2, Pencil } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";
import { deleteEmployee } from "@/services/employee.service";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";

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
      // an employee with salary payments stays in the books; mark them Terminated instead
      toast.error(error.code === "23503" ? `${employeeName} has salary records, so they can't be removed. Use Edit and set the status to Terminated.` : getFriendlyErrorMessage(error));
      return;
    }
    toast.success(`${employeeName} removed.`);
    router.refresh();
  }

  return (
    <div className="flex items-center gap-2.5">
      <Link prefetch={false} href={`/employees/${employeeId}/edit`} className="text-muted-foreground hover:text-foreground" title="Edit">
        <Pencil size={14} />
      </Link>
      {canDelete && (
        <ConfirmDialog
          trigger={<button className="text-red-600 hover:text-red-800"><Trash2 size={14} /></button>}
          title="Remove this employee?"
          description={`This will permanently remove "${employeeName}" from your team.`}
          confirmLabel="Remove"
          onConfirm={handleDelete}
        />
      )}
    </div>
  );
}