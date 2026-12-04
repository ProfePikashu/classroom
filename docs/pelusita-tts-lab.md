# Laboratorio Pelusita y TTS (04/12/2026)

Estado: propuesta de diseño y herramientas offline. No despliegue, API remota, servicio Windows, migración ni generación real aprobados todavía. Complementa la auditoría de consultas del PR #63 y FASE 13 del roadmap.

## Relevamiento del Classroom

Se inspeccionaron las 18 páginas HTML de frontend, sus scripts cargados, los módulos principales JS y el árbol del backend. Es revisión estática, no sesión autenticada ni prueba de navegación en producción.

| Pantalla | Función observada | Ayuda a revisar |
| --- | --- | --- |
| login.html | DNI + Twitch, ingreso de alumno/moderador; auth.js | Datos coincidentes, inscripción, sesión caducada; no carga Pelusita V2 |
| index.html | Inicio, avisos, Twitch, perfil | Próximo vivo, notificaciones y acceso a módulos |
| cursos.html | Catálogo y perfil del usuario | Diferencias de ediciones, dónde entrar; sin guía específica registrada |
| curso-ayrpc-2025.html | Estado académico histórico | No trasladar criterios de 2026 a 2025 |
| curso-ayrpc-2026.html | Panel académico, recorrido y progreso; preview docente | APTO, clases válidas, estado, clases futuras |
| clases-ayrpc-2025.html | Catálogo, video y recuperación de edición anterior | Validar disponibilidad y reglas específicas |
| clases-ayrpc-2026.html | Catálogo, progreso, presencia, token, ventana, recuperación | Dispositivos, 75%, código, REVISAR, video, cuestionario, incidentes |
| archivos.html | Materiales y archivos | Ubicación de diapositivas, recursos y permisos |
| exampro.html | Acceso a evaluación | Aptitud, examen y resultados; no inventar fechas/notas |
| gestion.html | Certificado, constancia, solicitud de baja | Requisitos y efectos; no ejecutar acciones automáticamente |
| perfil.html | Mis Datos, inscripciones, solicitudes de cambio | Usuario Twitch, correo y procedimiento de corrección |
| comunidad.html | Hilos, respuestas, adjuntos y moderación | Publicar, responder, permisos y normas |
| asistencias.html | Panel docente/moderador de estados y tiempos | Filtros, corrección con evidencia; permiso attendance.view |
| alumnos.html | Alumnos, solicitudes, bajas, edición | Permisos y confirmación de acciones; students.view |
| centro-notificaciones.html | Avisos, segmentación, plantillas y correo | Vista previa, destinatarios, envíos; notifications.manage |
| administrar-comunidad.html | Moderación y sanciones | community.moderate |
| admin.html | Roles y permisos | Solo docente según sidebar; backend autoritativo |
| reportes-errores.html | Bandeja de incidencias | Solo docente según sidebar; no mezclar con informes de MKC |

Fuentes: frontend/js/auth.js, roles.js, sidebar-v2.js, main.js y scripts de cada módulo; app/routers/classroom*.py en andyazhtec-backend. La presencia de un botón o script no prueba que una operación esté disponible para todos los roles. No incluir datos de sesión, información personal o credenciales en el catálogo público. Verificar backend y smokes autenticados antes de aprobar respuestas sobre operaciones.

### Estado de AyRPC 2026

Consulta de solo lectura de configuración y catálogo al 04/12: 12 módulos; clases 1 a 6 con video y duración; 7 a 12 aún sin video; todas tienen status pending y scheduled_at nulo en la tabla, por lo que no usar esos campos solos para inferir la fecha o el avance real. Configuración: 75% mínimo, 11 clases válidas (2-12), introducción opcional, examen requerido, reproducción completa y 5/6 respuestas correctas como regla general de recuperación. La configuración de 2025 no apareció en la consulta de reglas; no extrapolar. Para fechas, requisitos individuales, rúbricas, estado de recuperación o APTO usar la fuente académica vigente; no un WAV estático. El calendario operativo indica Microsoldadura I como siguiente clase; validar publicación antes de responder.

### Hallazgos Pelusita

- 17 de 18 HTML cargan el core V2; login no. Solo clases-ayrpc-2026.html carga además pelusita-v2-knowledge.js con el tutorial recover-class; la base contextual se carga en las 17 vistas.
- El core usa speechSynthesis local y guarda preferencias de voz; no reproduce todavía el catálogo de WAV de la web. FAQ y tutorial se despachan por ID; las respuestas cortas/largas, pasos, mensajes missing y textos de cierre requieren claves distintas.
- El inventario captura registros de las dos bases sin navegador, sesión ni red. Es candidato no aprobado: no captura todos los mensajes dinámicos/inline ni alternativas dependientes del DOM. Verificar si cada selector y texto coincide con comportamiento actual; no generar voz para inventario automáticamente.
- Revisar la antigua afirmación del tutorial de recuperación de que minimizar o cambiar de pestaña reinicia el contador a cero contra los mecanismos posteriores de checkpoint/resume y watchdog. No publicar una corrección sin verificar.
- pelusita-dialog.js conserva referencias históricas a AyRPC 2026 en preparación; no apareció cargado en las páginas inventariadas. No retirar código legacy sin comprobar dependencias.
- showHome limita las FAQ contextuales a seis y puede agregar la acción de recuperación. Diseñar búsqueda por intención y prioridad sin romper tutoriales, spotlight, ni permisos. La auditoría previa de 578 consultas deduplicadas guía las prioridades.

## Laboratorio ejecutable, sin credenciales

Node.js 22+, dependencias estándar. Desde la raíz del repo:

~~~powershell
node --test tests/pelusita-tts-lab.test.mjs
node tools/pelusita/inventory.mjs
~~~

El generador exige catálogo estático aprobado, versión 1, entradas con id, text y approved=true. Por ejemplo (solo fixture de laboratorio, no FAQ aprobada para producción):
~~~json
{"schemaVersion":1,"approved":true,"entries":[{"id":"lab.probe","text":"Prueba de voz de Pelusita.","approved":true}]}
~~~

Guardar el catálogo de laboratorio fuera del frontend y elegir una única carpeta de caché local. No crear copias por iteración. Planifica sin escribir ni llamar a la API; la generación real es explícita.

~~~powershell
node tools/pelusita/tts-worker.mjs --plan "$env:TEMP\pelusita-lab-catalog.json" "E:\VS\pelusita-tts-cache"
node tools/pelusita/tts-worker.mjs --generate "$env:TEMP\pelusita-lab-catalog.json" "E:\VS\pelusita-tts-cache"
~~~

La segunda línea se ejecutará solamente tras aprobar una prueba real. Usa endpoint fijo loopback 127.0.0.1:3900/v1/audio/speech, receta IndexTTS2 existente en la web (Spanish, voice 5449c98c, seed 2104365521, WAV), timeout 20 min, tamaño máximo 32 MiB, validación RIFF/PCM/float y archivos inmutables por SHA-256 de texto hablado + receta. Una misma frase comparte audio; un cambio de texto genera clave nueva. La cache no se limpia automáticamente. La publicación y el transporte remoto no están implementados. Un fallo de audio no modifica las webs.

## Próxima etapa: servicio compartido, propuesta sin desplegar

- Catálogo editorial versionado con IDs estables, respuestas y guías aprobadas. Texto dinámico/personal queda fuera del catálogo y se muestra como texto; nunca enviar sesiones, DNI, chats crudos ni tokens al motor.
- API central autoritativa valida catálogo, crea trabajos por clave de contenido y controla un manifiesto de audios listos; frontend solo consume audios/manifest, sin acceso a la cola ni a credenciales. Mantener texto y fallback local si audio no está.
- Worker saliente desde Windows, identidad separada y permisos mínimos, HTTPS autenticado; claim transaccional con lease, reintentos acotados, idempotencia, confirmación de hash/tamaño antes de marcar ready. No abrir puerto de VoiceStudio ni exponer túnel. No configurar service-role en frontend ni publicar credenciales.
- Storage/CDN candidato (Supabase Storage o R2) con assets inmutables, manifiesto versionado y publicación atómica; conservar el manifiesto anterior hasta validar el nuevo. Elegir proveedor, cuotas/costos y retención antes de aprovisionar.
- Validar arranque de VoiceStudio, compatibilidad Windows/NTFS, formato real de WAV, duración, consumo CPU/GPU, cortes/reintentos, comportamiento sin PC y permisos. Luego servicio programado con un único proceso, concurrencia inicial 1 y pausa manual durante clases.
- Integración Classroom: adaptar say/answer/tutorial render y cancelación a IDs de audio; conservar speechSynthesis opcional o fallback textual. Pruebas de mute, cierre, navegación, errores, autoplay móvil y animación expo/standby; sin audio sobre el stream si el usuario lo desactiva. No alterar seguimiento de asistencia, recuperación, sesión ni permisos.
- Primero probar con mocks, después localhost con el propietario de la PC, luego staging de API/Storage con fixtures, y recién con autorización explícita integrar y desplegar. Ningún cambio operativo antes de esa aprobación.



## Contraste adicional con el backend: reglas generales vs. rúbrica real

Se revisó `andyazhtec-backend/app/routers/classroom_recovery_registry.py`: las recuperaciones 1–6 están registradas y `public_recovery_config` devuelve required_correct_answers = len(questions). El frontend `ayrpc2026-recovery.js` usa el valor de esa configuración y muestra requeridos/total. El rollout de clase 6 documenta cinco preguntas y cinco aciertos. Por lo tanto, **no afirmar que todos los recuperatorios son 5/6**: ese valor pertenece a la configuración general de Supabase, no sustituye los requisitos específicos de cada rúbrica. No copiar preguntas ni criterios privados de corrección a Pelusita.

El frontend de recuperación carga tiempo confirmado del servidor y, al ocultar la pestaña, solicita flush de heartbeat, pausa el video y avisa que ese tiempo no cuenta. El tutorial antiguo afirma que vuelve a cero; esa afirmación debe revisarse, no repetirse como regla vigente. No confundir reproducción de recuperatorio con presencia del vivo. El panel en vivo indica que el código registrado no implica estado final inmediato: puede seguir PENDIENTE hasta cierre.

También se revisaron rutas de autenticación/permisos, solicitudes de cambio de datos, bajas por curso y estabilidad del token. Es evidencia de código, no verificación autenticada de disponibilidad actual. No automatizar operaciones académicas por voz.

## Catálogo editorial inicial (20 candidatas, ninguna aprobada)

`tools/pelusita/catalog.draft.json` contiene textos estáticos para revisión docente y deliberadamente es rechazado por el generador. IDs estables, sin usuarios, tokens, rúbricas privadas ni respuestas de examen. Las preguntas equivalentes podrán usar el mismo ID de respuesta después de diseñar el buscador. No publicar ni generar WAV antes de validar contenido y pronunciación. Las preguntas pendientes de evidencia específica (multidispositivo, cortes de Internet, límite temporal de recuperaciones, fechas y reglas del examen final) permanecen fuera de los textos aprobados.

| ID | Intención |
| --- | --- |
| classroom.login.identity | ¿Con qué datos ingreso? |
| classroom.login.invalid | ¿Qué hago si no reconoce mis datos? |
| classroom.profile.change | ¿Cómo corrijo mis datos? |
| ayrpc2026.attendance.minimum | ¿Qué porcentaje de presencia necesito? |
| ayrpc2026.attendance.code | ¿Ingresar el código significa que ya tengo el presente? |
| ayrpc2026.attendance.counter | ¿Qué hago si el contador no avanza? |
| ayrpc2026.attendance.review | ¿Qué significa REVISAR? |
| ayrpc2026.attendance.late | ¿Qué hago si llegué tarde a la clase? |
| ayrpc2026.recovery.start | ¿Cómo recupero una clase? |
| ayrpc2026.recovery.visibility | ¿Puedo cambiar de pestaña mientras recupero? |
| ayrpc2026.recovery.scoring | ¿Cuántas respuestas necesito acertar? |
| ayrpc2026.recovery.feedback | ¿Cómo sé qué respuesta está incompleta? |
| ayrpc2026.exam.eligibility | ¿Cuántas clases necesito para rendir? |
| ayrpc2026.exam.intro | ¿La primera clase es obligatoria para rendir? |
| classroom.materials | ¿Dónde encuentro las diapositivas y archivos? |
| classroom.notifications | ¿Dónde veo los avisos? |
| classroom.community | ¿Dónde puedo hacer consultas fuera de la clase? |
| classroom.management.withdrawal | ¿Cómo solicito la baja del curso? |
| classroom.exampro | ¿Dónde rindo el examen? |
| classroom.management.documents | ¿Dónde encuentro certificados o constancias? |

