# Normal Tipificada y Teorema Central del Límite (Sesión 9 · Luis)

Aplicativo web interactivo para la **Sesión 9 de Estadística** de Luis:
- **Simulador interactivo del Teorema Central del Límite (TCL)** con dos gráficos sincronizados: (1) la población original no normal $X$ junto a los puntos individuales de la última muestra extraída y (2) la distribución muestral de la media $\bar{X} \approx N(\mu, \sigma/\sqrt{n})$, de la suma $S_n \approx N(n\mu, \sigma\sqrt{n})$ y de la variable tipificada $Z \sim N(0,1)$.
- Incluye los **$10\,000$ registros reales** de `sesion_09_poblacion.csv` para extraer muestras aleatorias simples sin reemplazo en vivo ($+1$, $+200$, $2\,000$ muestras o animación continua), más factor de corrección por población finita (FPC).
- **Convertidor sincronizado** $\bar{X} \leftrightarrow S_n \leftrightarrow Z \leftrightarrow \Phi(Z)$ y explorador interactivo de la tabla $N(0,1)$.
- **Ejercicio tipo examen de la Ficha 9** resuelto paso a paso + tabla de los 30 registros de `sesion_09_muestra.csv` (con descarga directa de muestra y población) + cuestionario tipo examen de 6 preguntas.

Enlace en vivo: https://ng057830.github.io/tcl_luis/
