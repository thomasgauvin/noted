import { useCallback, useEffect, useRef, useState, createContext } from "react";
import { LocalFileSystem } from "../components/FileSystemAdapters/FileSystem/LocalFileSystem";
import { FileEditor } from "../components/MarkdownEditor/FileEditor";
import DirectoryNode, {
  createDirectoryNode,
  createDirectoryNodeFromElectron,
} from "../models/DirectoryNode";
import { PanelLeftOpen, PanelLeftClose } from "lucide-react";
import { WorkspaceSelector } from "../components/FileSystemAdapters/FileSystem/WorkspaceSelector";
import ResizableSidebar from "../components/ui/ResizableSidebar";
import { GettingStartedHelper } from "../components/FileSystemAdapters/FileSystem/GettingStartedHelper";

export const SidebarContext = createContext({
  width:300,
  panelIsOpen: true
});

export const EditorPage: React.FC = () => {
  const [selectedFile, setSelectedFile] = useState<DirectoryNode | null>(null); // [selectedFile, setSelectedFile
  const [selectedDirectory, setSelectedDirectory] =
    useState<DirectoryNode | null>(null);

  //sidebar resizing, also used by main section 
  const [panelIsOpen, setPanelIsOpen] = useState(true);
  const [minWidth, maxWidth, defaultWidth] = [250, 400, 300];
  const [width, setWidth] = useState(defaultWidth); 
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const selectionSequence = useRef(0);
  const statusTimeoutRef = useRef<number | null>(null);
  const isElectron = Boolean(window.noted);

  const showStatus = useCallback((message: string) => {
    setStatusMessage(message);
    if (statusTimeoutRef.current) {
      window.clearTimeout(statusTimeoutRef.current);
    }

    statusTimeoutRef.current = window.setTimeout(() => {
      setStatusMessage(null);
    }, 2200);
  }, []);

  const setWidthAndPersist = useCallback(
    (value: number | ((previousWidth: number) => number)) => {
      setWidth((previousWidth) => {
        const nextWidth =
          typeof value === "function" ? value(previousWidth) : value;
        window.noted?.settings.set("sidebarWidth", nextWidth);
        return nextWidth;
      });
    },
    []
  );

  const showError = useCallback(async (message: string) => {
    if (window.noted) {
      await window.noted.dialog.showError(message);
      return;
    }

    alert(message);
  }, []);

  const handleSetSelectedFile = useCallback(async (node: DirectoryNode | null) => {
    const sequence = ++selectionSequence.current;
    if (!node) return setSelectedFile(null);
    await node.loadFileContent();
    if (sequence === selectionSequence.current) {
      setSelectedFile(node);
    }
  }, []);

  const openWorkspace = useCallback(async () => {
    try {
      if (window.noted) {
        const directory = await window.noted.fs.selectDirectory();
        if (!directory) return;

        setSelectedDirectory(createDirectoryNodeFromElectron(directory));
        showStatus(`Opened ${directory.name}`);
      } else {
        const directoryHandle = await window.showDirectoryPicker?.();
        if (!directoryHandle) return;

        const directoryNode = await createDirectoryNode(directoryHandle);
        setSelectedDirectory(directoryNode);
        if (directoryNode) showStatus(`Opened ${directoryNode.getName()}`);
      }

      setSelectedFile(null);
      setPanelIsOpen(true);
    } catch (error) {
      console.error("Error selecting directory:", error);
      showError("Could not open that folder.");
    }
  }, [showError, showStatus]);

  const closeWorkspace = useCallback(async () => {
    selectionSequence.current += 1;
    setSelectedFile(null);
    setSelectedDirectory(null);
    setPanelIsOpen(true);
    showStatus("Closed workspace");

    await window.noted?.settings.delete("lastWorkspacePath");
  }, [showStatus]);

  const getCommandTargetDirectory = useCallback(() => {
    if (selectedFile?.isDirectory()) return selectedFile;
    return selectedFile?.parent || selectedDirectory;
  }, [selectedDirectory, selectedFile]);

  const createNote = useCallback(async () => {
    const parent = getCommandTargetDirectory();
    if (!parent) {
      await openWorkspace();
      return;
    }

    for (let counter = 0; counter < 100; counter++) {
      try {
        const node = await parent.createFile(
          counter === 0 ? "Untitled.md" : `Untitled (${counter}).md`
        );
        await handleSetSelectedFile(node || null);
        showStatus("Created note");
        return;
      } catch {
        // Try the next duplicate suffix.
      }
    }

    showError("Could not create a new note because too many files conflict.");
  }, [getCommandTargetDirectory, handleSetSelectedFile, openWorkspace, showError, showStatus]);

  const createFolder = useCallback(async () => {
    const parent = getCommandTargetDirectory();
    if (!parent) {
      await openWorkspace();
      return;
    }

    for (let counter = 0; counter < 100; counter++) {
      try {
        const node = await parent.createFolder(
          counter === 0 ? "Untitled Folder" : `Untitled Folder (${counter})`
        );
        await handleSetSelectedFile(node || null);
        showStatus("Created folder");
        return;
      } catch {
        // Try the next duplicate suffix.
      }
    }

    showError("Could not create a new folder because too many folders conflict.");
  }, [getCommandTargetDirectory, handleSetSelectedFile, openWorkspace, showError, showStatus]);

  useEffect(() => {
    if (!window.noted) return;

    window.noted.settings.get<number>("sidebarWidth").then((storedWidth) => {
      if (storedWidth && storedWidth >= minWidth && storedWidth <= maxWidth) {
        setWidth(storedWidth);
      }
    });

    window.noted.fs.openLastDirectory().then((directory) => {
      if (!directory) return;
      setSelectedDirectory(createDirectoryNodeFromElectron(directory));
    });
  }, [maxWidth, minWidth]);

  useEffect(() => {
    if (!window.noted) return;

    return window.noted.menu.onAction(async (action) => {
      if (typeof action === "object" && action.type === "open-workspace") {
        if (!action.payload.tree) return;

        const rootNode = createDirectoryNodeFromElectron(action.payload.tree);
        setSelectedDirectory(rootNode);
        setPanelIsOpen(true);
        showStatus(`Opened ${rootNode.getName()}`);

        if (action.payload.selectedPath) {
          await handleSetSelectedFile(
            rootNode.findNodeByElectronPath(action.payload.selectedPath)
          );
        } else {
          setSelectedFile(null);
        }

        return;
      }

      if (action === "open-folder") openWorkspace();
      if (action === "new-note") createNote();
      if (action === "new-folder") createFolder();
      if (action === "toggle-sidebar") setPanelIsOpen((isOpen) => !isOpen);
      if (action === "close-workspace") closeWorkspace();
    });
  }, [closeWorkspace, createFolder, createNote, handleSetSelectedFile, openWorkspace, showStatus]);

  return (
    <SidebarContext.Provider
      value={{
        width: width,
        panelIsOpen: panelIsOpen,
      }}
    >
      {isElectron && (
        <div className="app-drag-region fixed left-0 right-0 top-0 z-50 h-8 bg-zinc-50" />
      )}
      <div
        className={`EditorPage app-no-drag box-border flex h-dvh w-full overflow-hidden ${
          isElectron ? "pt-8" : ""
        }`}
      >
        <ResizableSidebar
          minWidth={minWidth}
          maxWidth={maxWidth}
          width={width}
          setWidth={setWidthAndPersist}
          hidden={!panelIsOpen || !selectedDirectory}
          style={{ maxWidth: `${width}px` }}
        >
          <LocalFileSystem
            selectedDirectory={selectedDirectory}
            setSelectedDirectory={setSelectedDirectory}
            selectedFile={selectedFile}
            setSelectedFile={handleSetSelectedFile}
            hidden={false}
            setPanelIsOpen={setPanelIsOpen}
            panelIsOpen={panelIsOpen}
            onStatus={showStatus}
          />
        </ResizableSidebar>
        {!selectedDirectory && (
          <WorkspaceSelector 
            setSelectedDirectory={setSelectedDirectory} />
        )}
        <main
          //the below css class and style is needed to have the main section take up the remaining space
          //using css calc instead of javascript for resizing upon window resizing
          //I am using ! to signify important such that the class overrides the style because
          //the style needs to be in line since it relies on width state and cannot be outside
          //in css
          className={`flex flex-1 h-full w-full relative grow
          ${panelIsOpen ? `-md:!max-w-full` : ""}
        `}
        >
          {(selectedDirectory && !selectedFile) && (
              <GettingStartedHelper
                onCreateNote={createNote}
                onOpenWorkspace={openWorkspace}
              />
            )}
          <div
            className={`flex-1 flex flex-col md:overflow-y-scroll
                h-full scrollbar scrollbar-thumb-zinc-200 scrollbar-track-zinc-100 scrollbar-thin scrollbar-thumb-rounded-full scrollbar-track-rounded-full 
                ${
                  //handle scroll prevention when on mobile and sidebar is open
                  panelIsOpen ? "overflow-clip" : "overflow-y-scroll"
                }
                ${
                  panelIsOpen && selectedFile && selectedFile.isFile()
                    ? "md:opacity-100 opacity-50"
                    : ""
                }
                ${
                  !selectedFile || (selectedFile && selectedFile.isDirectory())
                    ? " pattern-boxes pattern-gray-400 pattern-bg-white pattern-opacity-5 pattern-size-4"
                    : ""
                }
              `}
            onClick={() => {
              if (panelIsOpen && window.innerWidth < 768) {
                setPanelIsOpen(false);
              }
            }}
          >
            {selectedFile?.isFile() && (
              <div
                className="p-2 sticky top-0 z-10 bg-zinc-50 border-b border-zinc-200 flex items-center
              w-full
            "
              >
                <div
                  className="h-8 w-8 flex items-center justify-center hover:bg-zinc-200 rounded text-zinc-400 hover:text-zinc-500 cursor-pointer transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.96]"
                  onClick={() => {
                    setPanelIsOpen(!panelIsOpen);
                  }}
                >
                  {panelIsOpen ? (
                    <PanelLeftClose size={18} />
                  ) : (
                    <PanelLeftOpen size={18} />
                  )}
                </div>
                <div
                  className="ml-2 text-zinc-600 text-sm font-semibold
                max-w-[calc(100%-2rem)] truncate
              "
                >
                  <div
                    className="
                  overflow-ellipsis overflow-hidden whitespace-nowrap min-w-0 word-break break-words"
                  >
                    <span className="-md:hidden">
                      {
                        //if the depth is more than two, remove the middle and leave the first and last with ellipsis
                        selectedFile.getFullPath().split("/").length > 4
                          ? selectedFile.getFullPath().split("/")[0] +
                            " / " +
                            selectedFile.getFullPath().split("/")[1] +
                            " / ... / " +
                            selectedFile.getFullPath().split("/")[
                              selectedFile.getFullPath().split("/").length - 2
                            ] +
                            " / "
                          : selectedFile
                              .getFullPath()
                              .split("/")
                              .slice(0, length - 1)
                              .join(" / ") + " / "
                      }
                    </span>
                    <span>{selectedFile.getFullPath().split("/").pop()}</span>
                  </div>
                </div>
                <div className="ml-auto pl-3 text-xs font-medium text-zinc-400 tabular-nums">
                  {selectedFile.unsavedChanges ? "Saving..." : "Saved"}
                </div>
              </div>
            )}
            <div className="w-full max-w-3xl mx-auto pt-12 flex flex-1 flex-col">
              <div className="m-6 sm:m-8 md:m-10">
                {selectedFile?.blobUrl && (
                  <div>
                    <img src={selectedFile.blobUrl} />
                  </div>
                )}
                {selectedFile && selectedFile.isFile() && (
                  <FileEditor
                    selectedFile={selectedFile}
                    setSelectedFile={handleSetSelectedFile}
                  />
                )}
              </div>
            </div>
          </div>
        </main>
        {statusMessage && (
          <div className="pointer-events-none fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded bg-zinc-950/90 px-3 py-1.5 text-sm font-medium text-white shadow-[0_12px_32px_-16px_rgba(0,0,0,0.8)]">
            {statusMessage}
          </div>
        )}
      </div>
    </SidebarContext.Provider>
  );
};
