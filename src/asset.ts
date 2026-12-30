// Public files and generated endpoints share the Pages site prefix.
export const asset = (file: string) => `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${file}`;
