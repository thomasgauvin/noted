/// <reference types="vite/client" />

type ElectronDirectoryEntry = {
  name: string;
  kind: "file" | "directory";
  path: string;
  parentPath?: string | null;
  blobUrl?: string;
  children: ElectronDirectoryEntry[];
};

type NotedMenuAction =
  | "open-folder"
  | "new-note"
  | "new-folder"
  | "toggle-sidebar"
  | "close-workspace"
  | {
      type: "open-workspace";
      payload: {
        tree: ElectronDirectoryEntry | null;
        selectedPath: string | null;
      };
    };

interface Window {
  showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
  noted?: {
    fs: {
      selectDirectory: () => Promise<ElectronDirectoryEntry | null>;
      openLastDirectory: () => Promise<ElectronDirectoryEntry | null>;
      readFile: (filePath: string) => Promise<string>;
      writeFile: (filePath: string, content: string) => Promise<void>;
      writeBinaryFile: (
        parentPath: string,
        fileName: string,
        bytes: ArrayBuffer
      ) => Promise<string>;
      createFile: (parentPath: string, fileName: string) => Promise<ElectronDirectoryEntry>;
      createFolder: (parentPath: string, folderName: string) => Promise<ElectronDirectoryEntry>;
      renameFile: (filePath: string, newName: string) => Promise<string>;
      renameFolder: (
        folderPath: string,
        newName: string,
        newParentPath?: string
      ) => Promise<ElectronDirectoryEntry>;
      move: (
        sourcePath: string,
        destinationParentPath: string,
        name?: string
      ) => Promise<string>;
      delete: (targetPath: string) => Promise<void>;
    };
    shell: {
      openExternal: (url: string) => Promise<void>;
    };
    dialog: {
      confirmDelete: (name: string) => Promise<boolean>;
      showError: (message: string) => Promise<void>;
    };
    menu: {
      onAction: (callback: (action: NotedMenuAction) => void) => () => void;
    };
    settings: {
      get: <T>(key: string) => Promise<T | undefined>;
      set: (key: string, value: unknown) => Promise<void>;
      delete: (key: string) => Promise<void>;
    };
    google: {
      authenticate: (clientId: string) => Promise<string>;
    };
  };
}
