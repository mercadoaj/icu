/** Open the laptop file dialog and return a blob URL for the chosen video. */
export function pickLocalVideo(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "video/mp4,video/quicktime,video/webm,video/*";
    input.style.display = "none";
    let settled = false;
    const finish = (uri: string | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(uri);
    };
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) {
        finish(null);
        return;
      }
      const looksLikeVideo = file.type.startsWith("video/") || /\.(mp4|mov|m4v|webm)$/i.test(file.name);
      if (!looksLikeVideo) {
        if (!settled) {
          settled = true;
          input.remove();
          reject(new Error("Choose a video file."));
        }
        return;
      }
      finish(URL.createObjectURL(file));
    });
    input.addEventListener("cancel", () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}
