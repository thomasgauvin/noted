import { Button } from "../../ui/Button";
import { FilePlus, FolderOpen, PanelLeftOpen } from "lucide-react";

export function GettingStartedHelper({
  onCreateNote,
  onOpenWorkspace,
}: {
  onCreateNote: () => void;
  onOpenWorkspace: () => void;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-8">
      <div className="pointer-events-auto w-full max-w-md rounded-lg bg-white/95 p-6 text-center shadow-[0_18px_50px_-36px_rgba(0,0,0,0.45),0_1px_0_rgba(0,0,0,0.05)] outline outline-1 outline-black/10 backdrop-blur">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-md bg-zinc-100 text-zinc-500">
          <PanelLeftOpen size={22} />
        </div>
        <h1 className="text-lg font-semibold tracking-[-0.01em] text-zinc-950">
          No note selected
        </h1>
        <p className="mx-auto mt-1.5 max-w-sm text-sm leading-5 text-zinc-500">
          Pick a note from the sidebar, create a new one in this workspace, or open a different folder.
        </p>
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          <Button onClick={onCreateNote} className="h-9 gap-2 rounded-md">
            <FilePlus size={16} />
            New note
          </Button>
          <Button
            onClick={onOpenWorkspace}
            className="h-9 gap-2 rounded-md"
            variant="outline"
          >
            <FolderOpen size={16} />
            Open folder
          </Button>
        </div>
        <div className="mt-4 rounded-md bg-zinc-50 px-3 py-2 text-left text-xs leading-5 text-zinc-500 outline outline-1 outline-black/5">
          <span className="font-medium text-zinc-700">Tip:</span> Use Cmd+N for a new note, Cmd+O to open a folder, and Cmd+B to toggle the sidebar.
        </div>
      </div>
    </div>
  );
}
