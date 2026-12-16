import * as reportsService from '../services/reportsService.js';

export async function getMenuItems(req, res) {
  try {
    const result = await reportsService.getMenuItemsRanking(req.query.ids);
    return res.json(result);
  } catch (error) {
    console.error('Error en /api/reportes/menu-items:', error.message);
    return res.status(500).json({ message: error.message });
  }
}

export async function getSatisfaccionData(_req, res) {
  res.setHeader('Cache-Control', 'no-cache');
  try {
    const data = await reportsService.getSatisfaccionData();
    return res.json(data);
  } catch (error) {
    console.error('Error en /api/reportes/satisfaccion-data:', error.message);
    return res.status(500).json({ message: error.message });
  }
}

export async function getInformeConfig(_req, res) {
  res.setHeader('Cache-Control', 'no-cache');
  try {
    const data = await reportsService.getInformeConfig();
    return res.json(data);
  } catch (error) {
    console.error('Error en /api/reportes/informe-config:', error.message);
    return res.status(500).json({ message: error.message });
  }
}
