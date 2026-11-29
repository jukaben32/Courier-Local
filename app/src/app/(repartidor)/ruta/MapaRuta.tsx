"use client";

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import { marcasDelMapa, type ParadaMapa } from "@/lib/mapaRuta";
import type { Punto } from "@/lib/ruta";

const CENTRO_SPM: [number, number] = [18.4539, -69.3086];
const COLOR = { siguiente: "#ea580c", exacta: "#14213d", aproximada: "#8a8f98" };

/** Contenido de la burbuja, armado con textContent: los nombres vienen del Excel y no se confía en ellos. */
function burbuja(paradas: ParadaMapa[]): HTMLElement {
  const caja = document.createElement("div");
  for (const p of paradas) {
    const linea = document.createElement("p");
    linea.style.margin = "4px 0";
    linea.style.fontSize = "15px";
    linea.textContent = `${p.numero}. ${p.nombre} · ${p.etiquetaFranja}${p.ubicacionAproximada ? " (aproximado)" : ""}`;
    caja.appendChild(linea);
  }
  return caja;
}

/** Mapa (OpenStreetMap) con las paradas numeradas en el orden de la ruta. */
export function MapaRuta({ paradas, origen }: { paradas: ParadaMapa[]; origen: Punto | null }) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<{ L: typeof Leaflet; mapa: Leaflet.Map; capa: Leaflet.LayerGroup } | null>(null);
  const encuadre = useRef("");
  const [listo, setListo] = useState(false);
  const { marcas, sinPunto } = useMemo(() => marcasDelMapa(paradas), [paradas]);

  // Leaflet usa `window`: se carga solo en el navegador
  useEffect(() => {
    let cancelado = false;
    void import("leaflet").then((modulo) => {
      if (cancelado || !contenedor.current) return;
      const L = (modulo as unknown as { default?: typeof Leaflet }).default ?? modulo;
      const nuevo = L.map(contenedor.current, { scrollWheelZoom: false }).setView(CENTRO_SPM, 13);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(nuevo);
      mapa.current = { L, mapa: nuevo, capa: L.layerGroup().addTo(nuevo) };
      setListo(true);
    });
    return () => {
      cancelado = true;
      mapa.current?.mapa.remove();
      mapa.current = null;
      encuadre.current = "";
    };
  }, []);

  useEffect(() => {
    const actual = mapa.current;
    if (!listo || !actual) return;
    const { L, capa } = actual;
    capa.clearLayers();

    const puntos: [number, number][] = marcas.map((m) => [m.lat, m.lng]);
    const recorrido: [number, number][] = origen ? [[origen.lat, origen.lng], ...puntos] : puntos;
    if (recorrido.length > 1) L.polyline(recorrido, { color: COLOR.exacta, weight: 3, opacity: 0.55, dashArray: "6 8" }).addTo(capa);

    if (origen) {
      L.circleMarker([origen.lat, origen.lng], { radius: 9, color: "#fff", weight: 3, fillColor: "#2563eb", fillOpacity: 1 })
        .bindPopup("Estás aquí")
        .addTo(capa);
    }

    marcas.forEach((m, i) => {
      const color = i === 0 ? COLOR.siguiente : m.aproximada ? COLOR.aproximada : COLOR.exacta;
      const numeros = m.paradas.length > 3 ? `${m.paradas[0].numero}+${m.paradas.length - 1}` : m.paradas.map((p) => p.numero).join(",");
      const ancho = Math.max(32, 14 + numeros.length * 9);
      const icono = L.divIcon({
        className: "",
        iconSize: [ancho, 32],
        iconAnchor: [ancho / 2, 16],
        html: `<span style="display:grid;place-items:center;box-sizing:border-box;width:${ancho}px;height:32px;border-radius:16px;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4);background:${color};color:#fff;font:700 15px system-ui">${numeros}</span>`,
      });
      L.marker([m.lat, m.lng], { icon: icono, title: m.paradas.map((p) => p.nombre).join(", "), zIndexOffset: 1000 - i })
        .bindPopup(burbuja(m.paradas))
        .addTo(capa);
    });

    // Solo se vuelve a encuadrar cuando cambian las paradas: la pantalla se refresca sola y no debe quitar el zoom
    const clave = puntos.map((p) => p.join(",")).sort().join("|");
    if (clave && clave !== encuadre.current) {
      encuadre.current = clave;
      actual.mapa.fitBounds(recorrido, { padding: [30, 30], maxZoom: 16 });
    }
  }, [listo, marcas, origen]);

  return (
    <section aria-label="Mapa de la ruta" className="space-y-1">
      <div ref={contenedor} className="isolate h-80 w-full rounded-xl border border-linea bg-tarjeta sm:h-96" />
      <p className="text-xs text-tinta-2">
        Naranja: la siguiente. Gris: ubicación aproximada.
        {sinPunto > 0 && ` ${sinPunto} ${sinPunto === 1 ? "parada sin ubicación no sale" : "paradas sin ubicación no salen"} en el mapa.`}
      </p>
    </section>
  );
}
