import api from './api';

export const salonService = {
  async getAll() {
    return this.getSalones();
  },

  async getSalones() {
    try {
      const result = await api.get('/api/salones');
      return result?.salones || [];
    } catch (err) {
      console.error('Error al obtener salones de la base de datos:', err);
      return [];
    }
  },

  async getConfig() {
    return api.get('/api/salones', { includeConfig: '1' });
  },
};

export default salonService;
