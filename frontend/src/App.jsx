import { useEffect, useState } from "react";
import AsistenteView from "./components/AsistenteView";
import PanelGestionView from "./components/PanelGestionView";

export default function App() {
  const [ruta, setRuta] = useState(() => window.location.pathname);

  useEffect(() => {
    const manejarCambioRuta = () => setRuta(window.location.pathname);
    window.addEventListener("popstate", manejarCambioRuta);
    return () => window.removeEventListener("popstate", manejarCambioRuta);
  }, []);

  const navegarA = (destino) => {
    window.history.pushState({}, "", destino);
    setRuta(destino);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const esAdmin = ruta.startsWith("/admin");

  if (esAdmin) {
    return <PanelGestionView onVolver={() => navegarA("/")} />;
  }

  return <AsistenteView onIrAdmin={() => navegarA("/admin")} />;
}