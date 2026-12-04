import { Alert, AlertDescription } from "@/components/ui/alert";

export function PermissionAlert({ message }: { message: string }) {
  return (
    <Alert variant="destructive">
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}
