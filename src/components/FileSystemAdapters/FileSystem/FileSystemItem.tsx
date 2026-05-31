import { useEffect, useRef, useState } from "react";
import DirectoryNode from "../../../models/DirectoryNode";
import { ChevronDown, ChevronRight, FilePlus, FolderPlus } from "lucide-react";
import RightClickMenu from "./RightClickMenu";
import * as ContextMenu from "@radix-ui/react-context-menu";

export function FileSystemItem({
  node,
  depth,
  forceRerenderCounter,
  setForceRerenderCounter,
  setSelectedFile,
  handleFileSelect,
  currentlySelectedFile,
  handleDeleteFile,
  handleCreateFile,
  handleCreateFolder,
  handleRenameFolder,
  handleRenameFile,
  draggable,
  onStatus,
  controlledEditingNodeId,
  controlledEditingValue,
  setControlledEditingNodeId,
  setControlledEditingValue,
}: {
  node: DirectoryNode;
  depth: number;
  forceRerenderCounter: number;
  setForceRerenderCounter: (counter: number) => void;
  setSelectedFile: (file: DirectoryNode | null) => void;
  handleFileSelect: (file: DirectoryNode) => void;
  currentlySelectedFile: DirectoryNode | null;
  handleDeleteFile: (node: DirectoryNode) => void;
  handleCreateFile: (node: DirectoryNode) => void;
  handleCreateFolder: (node: DirectoryNode) => void;
  handleRenameFolder: (node: DirectoryNode, newName: string) => Promise<void> | void;
  handleRenameFile: (node: DirectoryNode, newName: string) => Promise<void> | void;
  draggable: boolean
  onStatus?: (message: string) => void;
  controlledEditingNodeId?: string | null;
  controlledEditingValue?: string;
  setControlledEditingNodeId?: (nodeId: string | null) => void;
  setControlledEditingValue?: (value: string) => void;
}) {
  const [expanded, setExpanded] = useState(depth === 0);
  const [isDragOver, setIsDragOver] = useState(false);
  const [localEditingNodeId, setLocalEditingNodeId] = useState<string | null>(null);
  const [localEditingValue, setLocalEditingValue] = useState("");
  const editInputRef = useRef<HTMLInputElement>(null);
  const dragEnterCount = useRef(0);
  const setEditingNodeId = setControlledEditingNodeId ?? setLocalEditingNodeId;
  const setEditingValue = setControlledEditingValue ?? setLocalEditingValue;
  const editingNodeId = setControlledEditingNodeId
    ? controlledEditingNodeId ?? null
    : localEditingNodeId;
  const editingValue = setControlledEditingValue
    ? controlledEditingValue ?? ""
    : localEditingValue;

  useEffect(() => {
    if (!editingNodeId) return;
    editInputRef.current?.focus();
    editInputRef.current?.select();
  }, [editingNodeId]);

  const startRename = (targetNode: DirectoryNode) => {
    setEditingNodeId(targetNode.getId());
    setEditingValue(targetNode.getName() || targetNode.name);
  };

  const cancelRename = () => {
    setEditingNodeId(null);
    setEditingValue("");
  };

  const commitRename = async (targetNode: DirectoryNode) => {
    const trimmedName = editingValue.trim();
    cancelRename();
    if (!trimmedName || trimmedName === (targetNode.getName() || targetNode.name)) return;

    if (targetNode.isDirectory()) {
      await handleRenameFolder(targetNode, trimmedName);
    } else {
      await handleRenameFile(targetNode, trimmedName);
    }
  };

  const renderInlineRename = (targetNode: DirectoryNode) => (
    <input
      ref={editInputRef}
      value={editingValue}
      onChange={(event) => setEditingValue(event.currentTarget.value)}
      onBlur={() => commitRename(targetNode)}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commitRename(targetNode);
        }

        if (event.key === "Escape") {
          event.preventDefault();
          cancelRename();
        }
      }}
      className="app-no-drag h-6 min-w-0 flex-1 rounded border border-blue-300 bg-white px-1.5 text-sm font-normal text-zinc-950 shadow-[0_0_0_2px_rgba(59,130,246,0.12)] outline-none"
    />
  );

  const handleOnDragStart = (e: React.DragEvent<HTMLDivElement>, node: DirectoryNode) => {
    e.dataTransfer.setData("node_id", node.getId());
    console.log(e.dataTransfer.getData("node_id"));
    e.stopPropagation();
  };

  const handleOnDragDrop = async (e: React.DragEvent<HTMLDivElement>, newParent: DirectoryNode) => {
    console.log(e.dataTransfer.getData("node_id"));
    console.log('dropping');
    console.log(newParent);

    const droppedNodeId = e.dataTransfer.getData("node_id");


    //get root node
    const rootNode = node.getRootNode();
    //get dropped node by id from rootNode
    const droppedNode = rootNode.getNodeById(droppedNodeId);

    try{
      await droppedNode?.moveNodeToNewParent(newParent);
      setForceRerenderCounter(forceRerenderCounter + 1);
      onStatus?.("Moved item");
      console.log("forced rerender");
    }
    catch(e){
      console.log(e);
      if (window.noted) {
        window.noted.dialog.showError(
          "Could not move this item because the destination has a conflicting name."
        );
      } else {
        alert("Could not move file due to conflicting file names in destination.")
      }
    }

    setIsDragOver(false);
    dragEnterCount.current = 0;
    e.preventDefault();
    e.stopPropagation();
  };

  const handleOnDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const handleOnDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    setIsDragOver(true);

    dragEnterCount.current += 1;

    e.preventDefault();
    e.stopPropagation();
  };

  const handleOnDragLeave = (e: React.DragEvent<HTMLDivElement>) => {

    dragEnterCount.current -= 1;

    if (dragEnterCount.current <= 0) {
      setIsDragOver(false);
    }

    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div
    key={node.getName()}
      className="select-none outline-zinc-400 rounded outline-dashed outline-0 transition-[outline-width,background-color] duration-150 ease-out"
      draggable={draggable}
      onDragStart={draggable ? (e) => handleOnDragStart(e, node) : undefined}
      onDrop={(e) => handleOnDragDrop(e, node)}
      onDragOver={handleOnDragOver}
      onDragEnter={handleOnDragEnter}
      onDragLeave={handleOnDragLeave}
      style={isDragOver? { outlineWidth: "1px" } : {}}
    >
      {depth === 0 ? null : (
        <div
          className="min-h-7 px-1 hover:bg-zinc-200/70 rounded flex items-center transition-colors duration-150 ease-out"
          onClick={() => {
            setExpanded(!expanded);
          }}
        >
          <div className="h-6 w-6 hover:bg-zinc-300 rounded flex items-center justify-center transition-colors duration-150 ease-out">
            {expanded ? (
              <ChevronDown size={16} className="cursor-pointer " />
            ) : (
              <ChevronRight size={16} className="cursor-pointer" />
            )}
          </div>

          <div className="flex justify-between w-full items-center">
            <div className="flex min-w-0 flex-1 items-center pl-0.5 text-sm">
              {editingNodeId === node.getId() ? renderInlineRename(node) : node.name}
            </div>
            <div className="flex">
              <div className="flex h-6 w-6 items-center justify-center ml-0.5 hover:bg-zinc-300 text-zinc-400 hover:text-zinc-600 rounded transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.96]">
                <FilePlus
                  size={16}
                  className="cursor-pointer"
                  onClick={(e) => {
                    handleCreateFile(node);
                    e.stopPropagation();
                  }}
                />
              </div>
              <div className="flex h-6 w-6 items-center justify-center ml-0.5 hover:bg-zinc-300 text-zinc-400 hover:text-zinc-600 rounded transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.96]">
                <FolderPlus
                  size={16}
                  className="cursor-pointer  "
                  onClick={(e) => {
                    handleCreateFolder(node);
                    e.stopPropagation();
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
      <div
        className={`${depth === 0 ? "" : "ml-4"} ${
          expanded ? "block" : "hidden"
        }`}
      >
        {node.children.map((child) => (
          <div key={child.getName()}>
            <ContextMenu.Root>
              <ContextMenu.Trigger className="ContextMenuTrigger">
                {!child.isDirectory() ? ( // Render file or folder depending on amount of children
                  <>
                    {child.isMarkdown && child.isMarkdown() ? ( //hide the images
                      <div //background color changes when file is hovered over
                        className={`ml-${(depth + 1) * 20} cursor-pointer
                                    text-sm
                                      min-h-7 px-2 py-0.5 hover:bg-zinc-200/70 rounded transition-colors duration-150 ease-out ${
                                        child.unsavedChanges ? "italic" : ""
                                      }
                                      ${
                                        currentlySelectedFile?.getFullPath() ===
                                        child.getFullPath()
                                           ? "bg-zinc-200/70 text-zinc-950"
                                          : ""
                                      }
                                      `}
                        draggable={true}
                        onDragStart={(e) => handleOnDragStart(e, child)}
                        onClick={() => handleFileSelect(child)}
                      >
                        <div className="pl-1">
                          {editingNodeId === child.getId()
                            ? renderInlineRename(child)
                            : `${child.getName()}${child.unsavedChanges ? "*" : ""}`}
                        </div>
                      </div>
                    ) : (
                      <></>
                    )}
                  </>
                ) : (
                  <FileSystemItem
                    node={child}
                    depth={depth + 1}
                    forceRerenderCounter={forceRerenderCounter}
                    setForceRerenderCounter={setForceRerenderCounter}
                    setSelectedFile={setSelectedFile}
                    handleFileSelect={handleFileSelect}
                    currentlySelectedFile={currentlySelectedFile}
                    handleDeleteFile={handleDeleteFile}
                    handleCreateFile={handleCreateFile}
                    handleCreateFolder={handleCreateFolder}
                    handleRenameFolder={handleRenameFolder}
                    handleRenameFile={handleRenameFile}
                    draggable={true}
                    onStatus={onStatus}
                    controlledEditingNodeId={editingNodeId}
                    controlledEditingValue={editingValue}
                    setControlledEditingNodeId={setEditingNodeId}
                    setControlledEditingValue={setEditingValue}
                  /> // Recursively render directory
                )}
              </ContextMenu.Trigger>
              <RightClickMenu
                onCreateFile={
                  child.isDirectory()
                    ? () => handleCreateFile(child)
                    : undefined
                }
                onCreateFolder={
                  child.isDirectory()
                    ? () => handleCreateFolder(child)
                    : undefined
                }
                onDelete={() => handleDeleteFile(child)}
                onRename={
                  child.isDirectory()
                    ? () => startRename(child)
                    : () => startRename(child)
                }
              />
            </ContextMenu.Root>
          </div>
        ))}
      </div>
    </div>
  );
}
