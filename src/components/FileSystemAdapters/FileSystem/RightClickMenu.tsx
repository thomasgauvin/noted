import { FilePlus, FolderPen, FolderPlus, Trash } from "lucide-react";
import * as ContextMenu from "@radix-ui/react-context-menu";

const RightClickMenu = ({ onCreateFile, onCreateFolder, onDelete, onRename }: 
  { 
    onCreateFile: (() => void) | undefined, 
    onCreateFolder: (() => void) | undefined,
    onDelete: () => void,
    onRename: () => void
  }) => {
  return (
    <ContextMenu.Portal
    >
      <ContextMenu.Content
        className={`min-w-[220px] bg-white rounded-md overflow-hidden p-1 z-40
        shadow-[0px_10px_38px_-10px_rgba(22,_23,_24,_0.35),_0px_10px_20px_-15px_rgba(22,_23,_24,_0.2)]`}

      > 
        {
          onCreateFile && (
            <ContextMenu.Item
              className={`text-sm leading-none rounded cursor-pointer
                flex items-center justify-between h-7 px-2 relative select-none outline-none 
                data-[disabled]:pointer-events-none 
                data-[highlighted]:bg-zinc-100`}
              onClick={() => {
                onCreateFile();
              }}
            >
              <div className="flex items-center"><FilePlus size={14} className="mr-2" />Create note</div>
              <span className="text-[11px] text-zinc-400">⌘N</span>
            </ContextMenu.Item>
          )
        }
        {
          onCreateFolder && (
            <ContextMenu.Item
              className={`text-sm leading-none rounded cursor-pointer
                flex items-center justify-between h-7 px-2 relative select-none outline-none 
                data-[disabled]:pointer-events-none 
                data-[highlighted]:bg-zinc-100`}
              onClick={() => {
                onCreateFolder();
              }}
            >
              <div className="flex items-center"><FolderPlus size={14} className="mr-2" />Create folder</div>
              <span className="text-[11px] text-zinc-400">⇧⌘N</span>
            </ContextMenu.Item>
          )
        }
        <ContextMenu.Item
          className={`text-sm leading-none rounded cursor-pointer
            flex items-center h-7 px-2 relative select-none outline-none 
            data-[disabled]:pointer-events-none 
            cursor-pointer
            data-[highlighted]:bg-zinc-100`}
          onClick={() => {
            onRename();
          }}
        >
          <FolderPen size={14} className="mr-2" />
          <div>Rename</div>
        </ContextMenu.Item>
        <ContextMenu.Separator className="h-px bg-zinc-100 my-1" />
        <ContextMenu.Item
          className={`text-sm leading-none rounded cursor-pointer text-red-600
            flex items-center h-7 px-2 relative select-none outline-none 
            data-[disabled]:pointer-events-none 
            data-[highlighted]:bg-red-50`}
          onClick={() => {
            onDelete();
          }}
        >
          <Trash size={14} className="mr-2" />
          <div>Delete</div>
        </ContextMenu.Item>
      </ContextMenu.Content>
    </ContextMenu.Portal>
  );
};

export default RightClickMenu;
