// The main function of this file is to define the operations for the local file system as functions
// and pass them down to the Folder component. The Folder component is then responsible for rendering
// and calling them

import { useEffect, useState } from "react";
import DirectoryNode, {
  createDirectoryNode,
} from "../../../models/DirectoryNode";
import { FileSystemItem } from "./FileSystemItem";
import { FilePlus, FolderPlus, X } from "lucide-react";

//sample react function
export const LocalFileSystem = ({
  selectedDirectory, //rootDirectory
  selectedFile,
  setSelectedFile,
  hidden,
  setPanelIsOpen,
  panelIsOpen,
  onStatus,
}: {
  selectedDirectory: DirectoryNode | null;
  setSelectedDirectory: (directory: DirectoryNode | null) => void;
  selectedFile: DirectoryNode | null;
  setSelectedFile: (node: DirectoryNode | null) => Promise<void>;
  hidden: boolean | null;
  setPanelIsOpen: (isOpen: boolean) => void;
  panelIsOpen: boolean;
  onStatus?: (message: string) => void;
}) => {

  const [forceRerenderCounter, setForceRerenderCounter] = useState(0);

  const showError = async (message: string) => {
    if (window.noted) {
      await window.noted.dialog.showError(message);
      return;
    }

    alert(message);
  };

  useEffect(() => {
    const fetchEntries = async () => {
      if (selectedDirectory?.directoryHandle) {
        const directoryNode = await getDirectoryRecursive(
          selectedDirectory.directoryHandle
        );

        setSelectedFile(directoryNode);
      }
    };

    fetchEntries();
  }, [selectedDirectory]);

  const getDirectoryRecursive = async (
    directoryHandle: FileSystemDirectoryHandle
  ) => {
    const rootDirectoryNode = await createDirectoryNode(directoryHandle);
    if (rootDirectoryNode) {
      return rootDirectoryNode;
    } else {
      return null;
    }
  };

  const isMobile = () => { return window.innerWidth < 768 };

  const handleFileSelect = async (node: DirectoryNode) => {
    setSelectedFile(node);
    //if on mobile, close panel
    if (isMobile()){
      setPanelIsOpen(false);
    }
  };

  const handleDeleteFile = async (node: DirectoryNode) => {
    console.log("deleting file");
    const nodeName = node.getName() || node.name;
    await node.delete();

    //determine if the selected file still exists, if it does, set the selected file to it (leave as is), otherwise set it to null
    if (selectedFile) {
      const selectedFileAsFoundInCurrentDirectory =
        selectedDirectory?.findChildByPath(selectedFile?.getFullPath());
      if (selectedFileAsFoundInCurrentDirectory) {
        setSelectedFile(
          selectedFileAsFoundInCurrentDirectory.getCopy() || null
        );
      } else {
        setSelectedFile(null);
      }
    } else {
      setSelectedFile(null);
    }

    setForceRerenderCounter(forceRerenderCounter + 1);
    onStatus?.(`Deleted ${nodeName}`);
  };

  const createFileHandlingDuplicates = async (parent: DirectoryNode) => {
    console.log("creating file");
    let counter = 0;
    while (true && counter < 100) {
      //limit to 100
      try {
        const node = await parent.createFile(
          counter === 0 ? "Untitled.md" : `Untitled (${counter}).md`
        );
        setSelectedFile(node || null);
        onStatus?.("Created note");
        return;
      } catch (error) {
        counter++;
      }
    }

    setForceRerenderCounter(forceRerenderCounter + 1);

    throw new Error("Could not create file");
  };

  const handleCreateFile = async (parent: DirectoryNode) => {
    console.log("creating file");

    try {
      await createFileHandlingDuplicates(parent);
    } catch (error) {
      console.error("Error creating file:", error);
      showError(
        "Could not create the note because too many files conflict."
      );
    }

    setForceRerenderCounter(forceRerenderCounter + 1);
  };

  const createFolderHandlingDuplicates = async (parent: DirectoryNode) => {
    let counter = 0;
    while (true && counter < 100) {
      //limit to 100
      try {
        const node = await parent.createFolder(
          counter === 0 ? "Untitled Folder" : `Untitled Folder (${counter})`
        );
        setSelectedFile(node || null);
        onStatus?.("Created folder");
        return;
      } catch (error) {
        counter++;
      }
    }

    setForceRerenderCounter(forceRerenderCounter + 1);

    throw new Error("Could not create folder");
  };

  const handleCreateFolder = async (parent: DirectoryNode) => {
    try {
      await createFolderHandlingDuplicates(parent);
    } catch (error) {
      console.error("Error creating folder:", error);
      showError(
        "Could not create the folder because too many folders conflict."
      );
    }
  };

  const handleRenameFolder = async (node: DirectoryNode, newName: string) => {
    if (newName && newName !== node.name) {
      await node.renameFolder(newName);
      setSelectedFile(selectedFile?.getCopy() || null);
      setForceRerenderCounter(forceRerenderCounter + 1);
      onStatus?.("Renamed folder");
    }
  };

  const handleRenameFile = async (node: DirectoryNode, newName: string) => {
    if (newName && newName !== (node.getName() || node.name)) {
      await node.renameFile(newName);
      setSelectedFile(selectedFile?.getCopy() || null);
      setForceRerenderCounter(forceRerenderCounter + 1);
      onStatus?.("Renamed note");
    }
  };

  const getClosestParentsFirstFile = (
    node: DirectoryNode | null
  ): DirectoryNode | null => {
    if (!node) return node;
    if (node.children.length > 0) {
      for (const child of node.children) {
        if (!child.isDirectory()) {
          return child;
        }
      }
    }

    if (node.parent) {
      return getClosestParentsFirstFile(node.parent);
    } else {
      return node;
    }
  };

  return (
    <div
      className={`bg-zinc-50 overflow-y-scroll ${hidden ? "hidden" : ""}
        w-full h-full scrollbar scrollbar-thumb-zinc-200 scrollbar-track-zinc-100 scrollbar-thin scrollbar-thumb-rounded-full scrollbar-track-rounded-full 
      `}
    >
      {selectedDirectory && (
        <div className="divide-y font-semibold text-base">
          <div className="text-sm p-2 text-zinc-500 flex flex-row justify-between items-center min-w-0">
            <div className="flex items-center shrink min-w-0">
              {panelIsOpen && selectedFile?.isFile() && (
                <>
                  <div className="pr-1 sticky top-0 cursor-pointer md:hidden">
                    <div className="w-fit p-1 hover:bg-zinc-200 rounded  text-zinc-400 hover:text-zinc-500 ">
                      <X onClick={() => setPanelIsOpen(false)} size={18} />
                    </div>
                  </div>
                </>
              )}
              <div className="overflow-hidden whitespace-nowrap overflow-ellipsis min-w-0 text-[13px] font-medium">
                {selectedDirectory.getName()}
              </div>
            </div>

            <div className="flex flex-row">
              <div
                className="flex h-7 w-7 items-center justify-center ml-0.5 hover:bg-zinc-200 text-zinc-400 hover:text-zinc-600 rounded cursor-pointer transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.96]"
                onClick={(e) => {
                  handleCreateFile(selectedDirectory);
                  e.stopPropagation();
                }}
              >
                <FilePlus size={18} />
              </div>
              <div
                className="flex h-7 w-7 items-center justify-center ml-0.5 hover:bg-zinc-200 text-zinc-400 hover:text-zinc-600 rounded cursor-pointer transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.96]"
                onClick={(e) => {
                  handleCreateFolder(selectedDirectory);
                  e.stopPropagation();
                }}
              >
                <FolderPlus size={18} />
              </div>
            </div>
          </div>
          <div className="font-normal p-1">
            <FileSystemItem
              key={forceRerenderCounter} //react does a shallow compare on an object to determine if it needs to rerender. since we are updating the object directly when
              //updating name/moving files, etc. and we don't want to create copies of the root selected directory unnecessarily (causes rerenders of file, remirror editor, etc.)
              //we are incrementing a counter that we can use to force the rerender of this. by setting it as the key to the filesystemitem, we can force the update for this
              node={selectedDirectory}
              depth={0}
              forceRerenderCounter={forceRerenderCounter}
              setForceRerenderCounter={setForceRerenderCounter}
              setSelectedFile={setSelectedFile}
              handleFileSelect={handleFileSelect}
              currentlySelectedFile={selectedFile}
              handleDeleteFile={handleDeleteFile}
              handleCreateFile={handleCreateFile}
              handleCreateFolder={handleCreateFolder}
              handleRenameFolder={handleRenameFolder}
              handleRenameFile={handleRenameFile}
              draggable={false}
              onStatus={onStatus}
            />
          </div>
        </div>
      )}
    </div>
  );
};
