-- Migración manual: lo que Drizzle no genera (research R9, R12; FR-034a).

-- Búsqueda por apellido sin distinguir mayúsculas (SC-007).
CREATE INDEX `usuario_search_text_idx` ON `usuario` (`search_text` COLLATE NOCASE);
--> statement-breakpoint
CREATE INDEX `usuario_dni_prefix_idx` ON `usuario` (`dni` COLLATE NOCASE);
--> statement-breakpoint
CREATE INDEX `estudiante_code_prefix_idx` ON `estudiante` (`student_code` COLLATE NOCASE);
--> statement-breakpoint
CREATE INDEX `medico_cmp_prefix_idx` ON `medico` (`cmp` COLLATE NOCASE);
--> statement-breakpoint

-- Eventos de seguridad de solo lectura: nadie puede editarlos ni borrarlos (FR-034a).
CREATE TRIGGER `evento_seguridad_no_update`
BEFORE UPDATE ON `evento_seguridad`
BEGIN
	SELECT RAISE(ABORT, 'evento_seguridad es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `evento_seguridad_no_delete`
BEFORE DELETE ON `evento_seguridad`
BEGIN
	SELECT RAISE(ABORT, 'evento_seguridad es de solo lectura');
END;
--> statement-breakpoint

-- Sin borrado físico de usuarios (FR-033): desactivar es una baja lógica.
CREATE TRIGGER `usuario_no_delete`
BEFORE DELETE ON `usuario`
BEGIN
	SELECT RAISE(ABORT, 'usuario no se elimina: use el estado inactive');
END;
