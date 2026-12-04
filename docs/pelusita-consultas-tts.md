# Pelusita V2: consultas reales, FAQs y TTS en Classroom

Fecha de referencia: 04/12/2026. FASE 13 del roadmap de AndyAzhTEC Classroom.
Estado: **análisis documentado; diseño e implementación pendientes de aprobación**. Prioridad P1 no bloqueante de la cursada.

## Evidencia de la auditoría

Cruce de solo lectura posterior a la limpieza de consultas de prueba, entre la tabla `public.consultations` del proyecto MKC en Supabase y la planilla interna Consultas Cursada 2026. El backend académico de Classroom se consultó por separado para validar las reglas.

| Indicador | Resultado |
| --- | ---: |
| Registros en la planilla | 614 |
| Registros en MKC | 596 |
| IDs compartidos | 596 |
| Exclusivos de la planilla | 18 |
| Exclusivos de MKC | 0 |
| Diferencias de autor, texto o estado para IDs compartidos | 0 |
| Grupos de mensajes repetidos del mismo usuario | 33 |
| Registros adicionales por repetición | 36 |
| Mensajes distintos por usuario y contenido normalizado | 578 |
| Registros MKC sin número de clase | 184 |

Los 18 registros exclusivos de la planilla son consultas históricas de Introducción; conservarlos. No restaurarlos ni borrar históricos automáticamente. No inferir la clase de los 184 registros sin asignación. Las 26 pruebas recientes se eliminaron de MKC y de la planilla; en esta última también se quitaron 84 pruebas antiguas. No se alteraron registros académicos.

### Temas de gestión más recurrentes

Clasificación preliminar por palabras clave de los 578 mensajes deduplicados; las categorías pueden superponerse y los resultados no son una clasificación semántica validada.

| Tema | Mensajes |
| --- | ---: |
| Asistencia, presencia y contador | 51 |
| Recuperatorios y grabaciones | 29 |
| Acceso y usuario | 23 |
| Materiales y enlaces | 17 |
| Inscripción y cronograma | 11 |
| Examen y certificado | 7 |

Los demás mensajes incluyen consultas técnicas de las clases; no todas deben convertirse en FAQs de gestión. El repositorio es público: no guardar usuarios, IDs de consultas, textos originales identificables, enlaces a documentos internos, credenciales ni datos personales. Usar métricas agregadas y casos de prueba anonimizados/parafraseados.

## Estado de Pelusita y problema identificado

Classroom conserva Pelusita V2 y sus guías contextuales:
- `frontend/js/pelusita-v2.js`
- `frontend/js/pelusita-v2-knowledge.js`
- `frontend/js/pelusita-v2-classroom-knowledge.js`

En el sitio principal, la base pública está en [ayrpc2026-public.ts](https://github.com/ProfePikashu/andyazhtec-v2/blob/main/lib/pelusita/ayrpc2026-public.ts). La reproducción de su buscador determinístico por patrones y términos sobre las consultas deduplicadas encontró 95 coincidencias y 483 sin coincidencia, frente a 26 FAQs públicas. No equivale a precisión ni a cobertura de la base específica de Classroom; muchas preguntas son técnicas. Se observaron colisiones de intención: preguntar por el máximo de recuperatorios puede seleccionar la cantidad de módulos; preguntar cómo ingresar puede devolver la definición de Classroom; dudas sobre dos monitores y ubicación de diapositivas pueden no devolver respuesta.

## Propuesta a diseñar (no aprobada como arquitectura definitiva)

- Definir una fuente canónica de conocimiento común, versionada por curso/edición, separando FAQs públicas de respuestas/guías contextuales autenticadas. Preservar spotlight, tutoriales y comportamiento existente.
- Cruce periódico de MKC y planilla por ID en solo lectura; deduplicar exclusivamente para análisis. Agrupar intenciones equivalentes, separar preguntas académicas, de soporte y técnicas; registrar frecuencia, cobertura y casos sin respuesta. No requerir cambios de MKC ni inventar respuestas a partir de preguntas.
- Priorizar búsquedas específicas frente a patrones generales y evitar colisiones. Evaluar alternativas antes de elegir arquitectura (patrones mejorados, clasificación de intención u otro enfoque). No imponer IA generativa ni servicios nuevos.
- Proponer respuestas para aprobación docente, con reglas verificadas y pruebas de regresión de consultas reales anonimizadas. Separar hechos generales de datos personales o estados académicos dinámicos; usar permisos existentes y no leer datos ajenos.
- Primera tanda: asistencia (75 %, código, desconexiones, contador, dispositivos, ventanas); recuperación (cantidad, llegada tarde, video, cuestionario); acceso (usuario Twitch, correo, inscripción); materiales (presentaciones, programas, repaso); examen (aptitud, introducción, alcance, continuidad).
- Reglas confirmadas en `classroom_course_rules` de AyRPC 2026 al 04/12: 75 % de presencia mínima, clases 2 a 12 obligatorias (11 válidas, PRESENTE/RECUPERADA), clase 1 opcional, recuperación habilitada con reproducción completa y configuración general de 5 respuestas correctas de 6. Validar reglas/rúbricas específicas y condiciones vigentes antes de publicar respuestas. No inferir plazos, nota del examen final, comportamiento de reconexión ni excepciones por fallos sin comprobarlos.

## TTS en Classroom: paridad con la web principal

El sitio público ya dispone de audios WAV pregenerados y utilidades de contenido, voz, solicitud, generación por lotes y reproducción en `lib/pelusita/`; referencias: `tts-content.ts`, `playback.ts`, `voice.ts`, `tts-batch.ts`, `scripts/pelusita/generate-tts.mjs`, `public/ayrpc/2026/pelusita/tts/` y `tests/pelusita/`. El texto hablado expande AyRPC al nombre completo.

Pendiente definir el catálogo definitivo de FAQs, respuestas contextuales y pasos de guías que requieren voz. Luego reproducir la experiencia ya existente en la web principal: misma voz validada, WAV estáticos versionados por ID, sincronización expo/standby, control de sonido persistente, interrupción de audio anterior y fallback de texto sin bloquear la UI. Mantener accesibilidad, navegación y compatibilidad móvil/escritorio. No generar audios para datos personalizados ni publicar audios/texto desactualizados; evaluar variante de texto y política de reproducción antes de implementar. Evitar costos no autorizados y duplicados de assets.

## Criterios de aceptación para cerrar FASE 13

- [ ] Docente aprueba alcance, diseño de conocimiento y respuestas; reglas verificadas por edición.
- [ ] Corpus de regresión anonimizado: intenciones prioritarias correctas, no respuestas generales erróneas ni regresiones de tutoriales.
- [ ] Cobertura y precisión medidas sobre conjunto etiquetado; casos desconocidos derivan a soporte o a la guía pertinente.
- [ ] Catálogo de audios aprobado, correspondencia texto/ID/WAV comprobada y pruebas de mute, cancelación, error, navegación y móvil.
- [ ] QA de Classroom y revisión en entorno aislado; aprobación explícita antes de despliegue.
- [ ] Roadmap actualizado con evidencia de resultados reales, no solo diseño.

Este documento no modifica código, asistencia, base de datos, configuración de producción ni audios. La implementación queda diferida hasta acordar el enfoque.
