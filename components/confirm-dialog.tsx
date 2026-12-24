import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export type Question = { title: string; description: string; action: string; run: () => void; danger?: boolean };
export type Ask = (question: Question) => void;
export const discardQuestion = (run: () => void): Question => ({
  title: 'Discard your changes?',
  description: 'You have edits that haven’t been saved.',
  action: 'Discard changes',
  danger: true,
  run,
});

export function ConfirmDialog({ question, onClose }: { question: Question | null; onClose: () => void }) {
  return (
    <AlertDialog
      open={!!question}
      onOpenChange={open => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent className="confirm">
        <AlertDialogHeader>
          <AlertDialogTitle>{question?.title}</AlertDialogTitle>
          <AlertDialogDescription>{question?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant={question?.danger ? 'destructive' : 'default'}
            onClick={() => {
              onClose();
              question?.run();
            }}
          >
            {question?.action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
