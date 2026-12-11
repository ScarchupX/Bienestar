CREATE TABLE `uso_asistente` (
	`usuario_id` text NOT NULL,
	`day` text NOT NULL,
	`questions` integer NOT NULL,
	PRIMARY KEY(`usuario_id`, `day`),
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "uso_asistente_questions_check" CHECK("uso_asistente"."questions" BETWEEN 0 AND 20)
);
