-- Migración manual (feature 003, data-model): índice parcial, triggers, historiales y CIE-10.
--> statement-breakpoint
CREATE UNIQUE INDEX `receta_primary_unique` ON `receta` (`consulta_id`) WHERE `kind` = 'primary';
--> statement-breakpoint
CREATE TRIGGER `consulta_no_update`
BEFORE UPDATE ON `consulta`
BEGIN
	SELECT RAISE(ABORT, 'consulta es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `consulta_no_delete`
BEFORE DELETE ON `consulta`
BEGIN
	SELECT RAISE(ABORT, 'consulta es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `signos_vitales_no_update`
BEFORE UPDATE ON `signos_vitales`
BEGIN
	SELECT RAISE(ABORT, 'signos_vitales es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `signos_vitales_no_delete`
BEFORE DELETE ON `signos_vitales`
BEGIN
	SELECT RAISE(ABORT, 'signos_vitales es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `diagnostico_no_update`
BEFORE UPDATE ON `diagnostico`
BEGIN
	SELECT RAISE(ABORT, 'diagnostico es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `diagnostico_no_delete`
BEFORE DELETE ON `diagnostico`
BEGIN
	SELECT RAISE(ABORT, 'diagnostico es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `tratamiento_no_update`
BEFORE UPDATE ON `tratamiento`
BEGIN
	SELECT RAISE(ABORT, 'tratamiento es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `tratamiento_no_delete`
BEFORE DELETE ON `tratamiento`
BEGIN
	SELECT RAISE(ABORT, 'tratamiento es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `detalle_receta_no_update`
BEFORE UPDATE ON `detalle_receta`
BEGIN
	SELECT RAISE(ABORT, 'detalle_receta es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `detalle_receta_no_delete`
BEFORE DELETE ON `detalle_receta`
BEGIN
	SELECT RAISE(ABORT, 'detalle_receta es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `descanso_medico_no_update`
BEFORE UPDATE ON `descanso_medico`
BEGIN
	SELECT RAISE(ABORT, 'descanso_medico es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `descanso_medico_no_delete`
BEFORE DELETE ON `descanso_medico`
BEGIN
	SELECT RAISE(ABORT, 'descanso_medico es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `adenda_no_update`
BEFORE UPDATE ON `adenda`
BEGIN
	SELECT RAISE(ABORT, 'adenda es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `adenda_no_delete`
BEFORE DELETE ON `adenda`
BEGIN
	SELECT RAISE(ABORT, 'adenda es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `auditoria_clinica_no_update`
BEFORE UPDATE ON `auditoria_clinica`
BEGIN
	SELECT RAISE(ABORT, 'auditoria_clinica es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `auditoria_clinica_no_delete`
BEFORE DELETE ON `auditoria_clinica`
BEGIN
	SELECT RAISE(ABORT, 'auditoria_clinica es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `receta_no_delete`
BEFORE DELETE ON `receta`
BEGIN
	SELECT RAISE(ABORT, 'receta no se elimina');
END;
--> statement-breakpoint
-- Solo se admite anular una receta vigente, sin tocar nada más.
CREATE TRIGGER `receta_only_annul`
BEFORE UPDATE ON `receta`
WHEN OLD.annulled_at IS NOT NULL OR NEW.annulled_at IS NULL
	OR NEW.id IS NOT OLD.id OR NEW.code IS NOT OLD.code OR NEW.consulta_id IS NOT OLD.consulta_id
	OR NEW.estudiante_id IS NOT OLD.estudiante_id OR NEW.medico_id IS NOT OLD.medico_id
	OR NEW.kind IS NOT OLD.kind OR NEW.request_id IS NOT OLD.request_id OR NEW.issued_at IS NOT OLD.issued_at
BEGIN
	SELECT RAISE(ABORT, 'receta solo se puede anular una vez');
END;
--> statement-breakpoint
CREATE TRIGGER `receta_max_complementary`
BEFORE INSERT ON `receta`
WHEN NEW.kind = 'complementary'
BEGIN
	SELECT RAISE(ABORT, 'PRESCRIPTION_LIMIT')
	WHERE (SELECT COUNT(*) FROM `receta` WHERE consulta_id = NEW.consulta_id AND kind = 'complementary' AND annulled_at IS NULL) >= 2;
END;
--> statement-breakpoint
-- Todo estudiante nuevo recibe su historial (año de alta en hora de Lima, UTC-5).
CREATE TRIGGER `estudiante_clinical_record`
AFTER INSERT ON `estudiante`
BEGIN
	INSERT INTO `contador_clinico` (kind, year, last_number)
		SELECT 'HC', CAST(strftime('%Y', (u.created_at - 18000000) / 1000, 'unixepoch') AS INTEGER), 1 FROM `usuario` u WHERE u.id = NEW.usuario_id
		ON CONFLICT (kind, year) DO UPDATE SET last_number = last_number + 1;
	INSERT INTO `historial_clinico` (estudiante_id, number, created_at)
		SELECT NEW.usuario_id, printf('HC-%d-%04d', c.year, c.last_number), u.created_at
		FROM `usuario` u JOIN `contador_clinico` c ON c.kind = 'HC' AND c.year = CAST(strftime('%Y', (u.created_at - 18000000) / 1000, 'unixepoch') AS INTEGER)
		WHERE u.id = NEW.usuario_id;
	INSERT INTO `antecedente` (estudiante_id) VALUES (NEW.usuario_id);
END;
--> statement-breakpoint
-- [carga] Historiales de los estudiantes que ya existían, en orden de alta.
INSERT INTO `historial_clinico` (estudiante_id, number, created_at)
SELECT usuario_id, printf('HC-%d-%04d', year, row_number() OVER (PARTITION BY year ORDER BY created_at, usuario_id)), created_at
FROM (
	SELECT e.usuario_id AS usuario_id, u.created_at AS created_at, CAST(strftime('%Y', (u.created_at - 18000000) / 1000, 'unixepoch') AS INTEGER) AS year
	FROM `estudiante` e JOIN `usuario` u ON u.id = e.usuario_id
);
--> statement-breakpoint
-- [carga]
INSERT INTO `antecedente` (estudiante_id)
SELECT estudiante_id FROM `historial_clinico` WHERE estudiante_id NOT IN (SELECT estudiante_id FROM `antecedente`);
--> statement-breakpoint
-- [carga] El contador queda en el último número usado de cada año.
INSERT INTO `contador_clinico` (kind, year, last_number)
SELECT 'HC', CAST(substr(number, 4, 4) AS INTEGER), MAX(CAST(substr(number, 9) AS INTEGER))
FROM `historial_clinico` WHERE true GROUP BY substr(number, 4, 4)
ON CONFLICT (kind, year) DO UPDATE SET last_number = max(last_number, excluded.last_number);
--> statement-breakpoint
CREATE TRIGGER `borrador_consulta_discard`
AFTER UPDATE OF `status` ON `cita`
WHEN NEW.status IN ('cancelled', 'reschedule_required')
BEGIN
	DELETE FROM `borrador_consulta` WHERE cita_id = NEW.id;
END;
--> statement-breakpoint
-- RN07 (research R6): llegada y cambio de consultorio ya no lo disparan.
DROP TRIGGER `cita_one_active_per_specialty_update`;
--> statement-breakpoint
CREATE TRIGGER `cita_one_active_per_specialty_update`
BEFORE UPDATE OF `status`, `starts_at`, `especialidad_id` ON `cita`
WHEN NEW.status = 'scheduled' AND NEW.starts_at > NEW.updated_at
BEGIN
	SELECT RAISE(ABORT, 'RN07_SPECIALTY')
	WHERE EXISTS (
		SELECT 1 FROM `cita` AS other
		WHERE other.id <> NEW.id
			AND other.estudiante_id = NEW.estudiante_id
			AND other.especialidad_id = NEW.especialidad_id
			AND (other.status = 'reschedule_required' OR (other.status = 'scheduled' AND other.starts_at > NEW.updated_at))
	);
END;
--> statement-breakpoint
-- Catálogo CIE-10 frecuente en atención universitaria, en todos los entornos (FR-037).
INSERT INTO `codigo_cie10` (code, description, search_text) VALUES
	('A09', 'Diarrea y gastroenteritis de presunto origen infeccioso', 'a09 diarrea y gastroenteritis de presunto origen infeccioso'),
	('B01.9', 'Varicela sin complicaciones', 'b01.9 varicela sin complicaciones'),
	('B35.9', 'Dermatofitosis, no especificada', 'b35.9 dermatofitosis, no especificada'),
	('B37.3', 'Candidiasis de la vulva y de la vagina', 'b37.3 candidiasis de la vulva y de la vagina'),
	('B82.9', 'Parasitosis intestinal, sin otra especificación', 'b82.9 parasitosis intestinal, sin otra especificacion'),
	('D50.9', 'Anemia por deficiencia de hierro, sin otra especificación', 'd50.9 anemia por deficiencia de hierro, sin otra especificacion'),
	('E44.1', 'Desnutrición proteicocalórica leve', 'e44.1 desnutricion proteicocalorica leve'),
	('E66.9', 'Obesidad, no especificada', 'e66.9 obesidad, no especificada'),
	('E78.5', 'Hiperlipidemia, no especificada', 'e78.5 hiperlipidemia, no especificada'),
	('F32.9', 'Episodio depresivo, no especificado', 'f32.9 episodio depresivo, no especificado'),
	('F41.1', 'Trastorno de ansiedad generalizada', 'f41.1 trastorno de ansiedad generalizada'),
	('F41.9', 'Trastorno de ansiedad, no especificado', 'f41.9 trastorno de ansiedad, no especificado'),
	('F43.2', 'Trastornos de adaptación', 'f43.2 trastornos de adaptacion'),
	('F51.0', 'Insomnio no orgánico', 'f51.0 insomnio no organico'),
	('G43.9', 'Migraña, no especificada', 'g43.9 migrana, no especificada'),
	('G44.2', 'Cefalea debida a tensión', 'g44.2 cefalea debida a tension'),
	('H10.9', 'Conjuntivitis, no especificada', 'h10.9 conjuntivitis, no especificada'),
	('H52.1', 'Miopía', 'h52.1 miopia'),
	('H52.2', 'Astigmatismo', 'h52.2 astigmatismo'),
	('H60.9', 'Otitis externa, sin otra especificación', 'h60.9 otitis externa, sin otra especificacion'),
	('H66.9', 'Otitis media, no especificada', 'h66.9 otitis media, no especificada'),
	('I10', 'Hipertensión esencial (primaria)', 'i10 hipertension esencial (primaria)'),
	('J00', 'Rinofaringitis aguda (resfriado común)', 'j00 rinofaringitis aguda (resfriado comun)'),
	('J01.9', 'Sinusitis aguda, no especificada', 'j01.9 sinusitis aguda, no especificada'),
	('J02.9', 'Faringitis aguda, no especificada', 'j02.9 faringitis aguda, no especificada'),
	('J03.9', 'Amigdalitis aguda, no especificada', 'j03.9 amigdalitis aguda, no especificada'),
	('J06.9', 'Infección aguda de las vías respiratorias superiores, no especificada', 'j06.9 infeccion aguda de las vias respiratorias superiores, no especificada'),
	('J11.1', 'Influenza con otras manifestaciones respiratorias', 'j11.1 influenza con otras manifestaciones respiratorias'),
	('J20.9', 'Bronquitis aguda, no especificada', 'j20.9 bronquitis aguda, no especificada'),
	('J30.4', 'Rinitis alérgica, no especificada', 'j30.4 rinitis alergica, no especificada'),
	('J45.9', 'Asma, no especificada', 'j45.9 asma, no especificada'),
	('K02.9', 'Caries dental, no especificada', 'k02.9 caries dental, no especificada'),
	('K04.0', 'Pulpitis', 'k04.0 pulpitis'),
	('K05.1', 'Gingivitis crónica', 'k05.1 gingivitis cronica'),
	('K08.8', 'Otras afecciones especificadas de los dientes y de sus estructuras de sostén', 'k08.8 otras afecciones especificadas de los dientes y de sus estructuras de sosten'),
	('K21.9', 'Enfermedad del reflujo gastroesofágico sin esofagitis', 'k21.9 enfermedad del reflujo gastroesofagico sin esofagitis'),
	('K29.7', 'Gastritis, no especificada', 'k29.7 gastritis, no especificada'),
	('K30', 'Dispepsia', 'k30 dispepsia'),
	('K58.9', 'Síndrome del colon irritable sin diarrea', 'k58.9 sindrome del colon irritable sin diarrea'),
	('K59.0', 'Constipación', 'k59.0 constipacion'),
	('L20.9', 'Dermatitis atópica, no especificada', 'l20.9 dermatitis atopica, no especificada'),
	('L23.9', 'Dermatitis alérgica de contacto, de causa no especificada', 'l23.9 dermatitis alergica de contacto, de causa no especificada'),
	('L50.9', 'Urticaria, no especificada', 'l50.9 urticaria, no especificada'),
	('L70.0', 'Acné vulgar', 'l70.0 acne vulgar'),
	('M25.5', 'Dolor en articulación', 'm25.5 dolor en articulacion'),
	('M54.2', 'Cervicalgia', 'm54.2 cervicalgia'),
	('M54.5', 'Lumbago no especificado', 'm54.5 lumbago no especificado'),
	('M62.6', 'Distensión muscular', 'm62.6 distension muscular'),
	('M79.1', 'Mialgia', 'm79.1 mialgia'),
	('N30.0', 'Cistitis aguda', 'n30.0 cistitis aguda'),
	('N39.0', 'Infección de vías urinarias, sitio no especificado', 'n39.0 infeccion de vias urinarias, sitio no especificado'),
	('N94.6', 'Dismenorrea, no especificada', 'n94.6 dismenorrea, no especificada'),
	('R05', 'Tos', 'r05 tos'),
	('R10.4', 'Otros dolores abdominales y los no especificados', 'r10.4 otros dolores abdominales y los no especificados'),
	('R11', 'Náusea y vómito', 'r11 nausea y vomito'),
	('R42', 'Mareo y desvanecimiento', 'r42 mareo y desvanecimiento'),
	('R50.9', 'Fiebre, no especificada', 'r50.9 fiebre, no especificada'),
	('R51', 'Cefalea', 'r51 cefalea'),
	('S93.4', 'Esguinces y torceduras del tobillo', 's93.4 esguinces y torceduras del tobillo'),
	('T78.4', 'Alergia no especificada', 't78.4 alergia no especificada'),
	('Z00.0', 'Examen médico general', 'z00.0 examen medico general'),
	('Z71.3', 'Consulta para instrucción y vigilancia de la dieta', 'z71.3 consulta para instruccion y vigilancia de la dieta');
