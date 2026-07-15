/**
 * 把用户选择的文件读成可用于拼图的 HTMLImageElement。
 * @param {File} file
 * @returns {Promise<{ image: HTMLImageElement, dataUrl: string, name: string }>}
 */
export function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read that file'));
    reader.onload = () => {
      const image = new Image();
      image.onload = () =>
        resolve({ image, dataUrl: reader.result, name: file.name });
      image.onerror = () => reject(new Error('Could not decode that image — try another one'));
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
