const exporters = new Map();
export function registerExporter(exporter) { if (!exporter || typeof exporter.id !== 'string' || !exporter.id || typeof exporter.label !== 'string' || typeof exporter.export !== 'function') throw new TypeError('Invalid exporter'); exporters.set(exporter.id, exporter); return () => { if (exporters.get(exporter.id) === exporter) exporters.delete(exporter.id); }; }
export const getExporters = () => [...exporters.values()];
