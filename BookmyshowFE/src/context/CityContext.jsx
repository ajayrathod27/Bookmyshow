import { createContext, useContext, useState, useEffect } from 'react';
import { apiRequest } from '../api';

const CityContext = createContext(null);
const CITY_KEY = 'cinepulse_city_id';

export function CityProvider({ children }) {
  const [cities, setCities] = useState([]);
  const [selectedCityId, setSelectedCityId] = useState(() => {
    const saved = localStorage.getItem(CITY_KEY);
    return saved ? Number(saved) : null;
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingCities, setLoadingCities] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadCities() {
      try {
        const data = await apiRequest('/cities');
        if (!active) return;
        setCities(data.cities || []);
        if (data.cities?.length > 0) {
          setSelectedCityId((prev) => {
            const exists = data.cities.some((c) => c.id === prev);
            const next = exists ? prev : data.cities[0].id;
            localStorage.setItem(CITY_KEY, String(next));
            return next;
          });
        }
      } catch {
        // Handled by downstream views
      } finally {
        if (active) setLoadingCities(false);
      }
    }
    loadCities();
    return () => {
      active = false;
    };
  }, []);

  const selectCity = (cityId) => {
    const id = Number(cityId);
    setSelectedCityId(id);
    localStorage.setItem(CITY_KEY, String(id));
  };

  const selectedCity = cities.find((c) => c.id === selectedCityId) || null;

  return (
    <CityContext.Provider
      value={{
        cities,
        selectedCity,
        selectedCityId,
        selectCity,
        searchQuery,
        setSearchQuery,
        loadingCities,
      }}
    >
      {children}
    </CityContext.Provider>
  );
}

export function useCity() {
  const ctx = useContext(CityContext);
  if (!ctx) throw new Error('useCity must be used inside CityProvider');
  return ctx;
}
