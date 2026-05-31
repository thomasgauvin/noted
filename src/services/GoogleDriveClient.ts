const DRIVE_FOLDER_MIME_TYPE = "application/vnd.google-apps.folder";
const GOOGLE_IDENTITY_SCRIPT_URL = "https://accounts.google.com/gsi/client";
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";

type GoogleTokenResponse = {
  access_token: string;
  expires_in?: number;
};

type GoogleTokenClient = {
  requestAccessToken: (options?: { prompt?: string }) => void;
};

type GoogleIdentityWindow = Window & {
  google?: {
    accounts: {
      oauth2: {
        initTokenClient: (options: {
          client_id: string;
          scope: string;
          callback: (response: GoogleTokenResponse) => void;
          error_callback?: (error: unknown) => void;
        }) => GoogleTokenClient;
      };
    };
  };
};

export type GoogleDriveEntry = {
  id: string;
  name: string;
  mimeType: string;
  parents?: string[];
};

export class GoogleDriveClient {
  accessToken: string;

  constructor(accessToken: string) {
    this.accessToken = accessToken;
  }

  static async authenticate(clientId: string): Promise<GoogleDriveClient> {
    if (window.noted?.google) {
      const accessToken = await window.noted.google.authenticate(clientId);
      return new GoogleDriveClient(accessToken);
    }

    await loadGoogleIdentityScript();

    const googleWindow = window as GoogleIdentityWindow;
    if (!googleWindow.google) {
      throw new Error("Google Identity Services failed to load");
    }

    return new Promise((resolve, reject) => {
      const tokenClient = googleWindow.google!.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: DRIVE_SCOPE,
        callback: (response) => {
          if (!response.access_token) {
            reject(new Error("Google Drive authorization failed"));
            return;
          }

          resolve(new GoogleDriveClient(response.access_token));
        },
        error_callback: reject,
      });

      tokenClient.requestAccessToken({ prompt: "consent" });
    });
  }

  async getOrCreateRootFolder(): Promise<GoogleDriveEntry> {
    const existingFolder = await this.findFolder("Noted", "root");
    if (existingFolder) return existingFolder;

    return this.createFolder("root", "Noted");
  }

  async listChildren(parentId: string): Promise<GoogleDriveEntry[]> {
    const query = encodeURIComponent(
      `'${parentId}' in parents and trashed = false and (` +
        `mimeType = '${DRIVE_FOLDER_MIME_TYPE}' or ` +
        `name contains '.md' or name contains '.markdown' or name contains '.png' or name contains '.jpg' or name contains '.jpeg' or name contains '.gif' or name contains '.svg')`
    );
    const response = await this.request<{ files: GoogleDriveEntry[] }>(
      `/files?q=${query}&fields=files(id,name,mimeType,parents)&orderBy=folder,name`
    );

    return response.files;
  }

  async readTextFile(fileId: string): Promise<string> {
    const response = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
      {
        headers: this.headers(),
      }
    );

    if (!response.ok) throw new Error(await response.text());
    return response.text();
  }

  async readBlob(fileId: string): Promise<Blob> {
    const response = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
      {
        headers: this.headers(),
      }
    );

    if (!response.ok) throw new Error(await response.text());
    return response.blob();
  }

  async writeTextFile(fileId: string, content: string): Promise<void> {
    const response = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`,
      {
        method: "PATCH",
        headers: {
          ...this.headers(),
          "Content-Type": "text/markdown; charset=utf-8",
        },
        body: content,
      }
    );

    if (!response.ok) throw new Error(await response.text());
  }

  async createTextFile(parentId: string, name: string): Promise<GoogleDriveEntry> {
    return this.multipartUpload(
      { name, parents: [parentId], mimeType: "text/markdown" },
      "",
      "text/markdown"
    );
  }

  async createBinaryFile(
    parentId: string,
    name: string,
    bytes: ArrayBuffer,
    mimeType: string
  ): Promise<GoogleDriveEntry> {
    return this.multipartUpload(
      { name, parents: [parentId], mimeType },
      new Blob([bytes], { type: mimeType }),
      mimeType
    );
  }

  async createFolder(parentId: string, name: string): Promise<GoogleDriveEntry> {
    return this.request<GoogleDriveEntry>("/files?fields=id,name,mimeType,parents", {
      method: "POST",
      body: JSON.stringify({
        name,
        mimeType: DRIVE_FOLDER_MIME_TYPE,
        parents: [parentId],
      }),
    });
  }

  async rename(fileId: string, name: string): Promise<GoogleDriveEntry> {
    return this.request<GoogleDriveEntry>(`/files/${fileId}?fields=id,name,mimeType,parents`, {
      method: "PATCH",
      body: JSON.stringify({ name }),
    });
  }

  async move(
    fileId: string,
    oldParentId: string,
    newParentId: string
  ): Promise<GoogleDriveEntry> {
    return this.request<GoogleDriveEntry>(
      `/files/${fileId}?addParents=${newParentId}&removeParents=${oldParentId}&fields=id,name,mimeType,parents`,
      { method: "PATCH" }
    );
  }

  async delete(fileId: string): Promise<void> {
    await this.request(`/files/${fileId}`, { method: "DELETE" });
  }

  private async findFolder(
    name: string,
    parentId: string
  ): Promise<GoogleDriveEntry | null> {
    const query = encodeURIComponent(
      `name = '${escapeDriveQuery(name)}' and mimeType = '${DRIVE_FOLDER_MIME_TYPE}' and '${parentId}' in parents and trashed = false`
    );
    const response = await this.request<{ files: GoogleDriveEntry[] }>(
      `/files?q=${query}&fields=files(id,name,mimeType,parents)&pageSize=1`
    );

    return response.files[0] || null;
  }

  private async multipartUpload(
    metadata: { name: string; parents: string[]; mimeType: string },
    content: string | Blob,
    mimeType: string
  ): Promise<GoogleDriveEntry> {
    const delimiter = "-------noted-drive-boundary";
    const body = new Blob(
      [
        `--${delimiter}\r\n`,
        "Content-Type: application/json; charset=UTF-8\r\n\r\n",
        JSON.stringify(metadata),
        `\r\n--${delimiter}\r\n`,
        `Content-Type: ${mimeType}\r\n\r\n`,
        content,
        `\r\n--${delimiter}--`,
      ],
      { type: `multipart/related; boundary=${delimiter}` }
    );

    const response = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,parents",
      {
        method: "POST",
        headers: this.headers(),
        body,
      }
    );

    if (!response.ok) throw new Error(await response.text());
    return response.json();
  }

  private async request<T = void>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await fetch(`https://www.googleapis.com/drive/v3${path}`, {
      ...init,
      headers: {
        ...this.headers(),
        "Content-Type": "application/json",
        ...init.headers,
      },
    });

    if (!response.ok) throw new Error(await response.text());
    if (response.status === 204) return undefined as T;
    return response.json();
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.accessToken}`,
    };
  }
}

export const isGoogleDriveFolder = (mimeType: string) =>
  mimeType === DRIVE_FOLDER_MIME_TYPE;

const loadGoogleIdentityScript = () =>
  new Promise<void>((resolve, reject) => {
    if ((window as GoogleIdentityWindow).google) {
      resolve();
      return;
    }

    const script = document.createElement("script");
    script.src = GOOGLE_IDENTITY_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load Google Identity Services"));
    document.head.appendChild(script);
  });

const escapeDriveQuery = (value: string) => value.replaceAll("'", "\\'");
