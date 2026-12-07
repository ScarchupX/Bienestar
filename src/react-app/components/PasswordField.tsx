import { Eye, EyeOff, Lock } from "lucide-react";
import { forwardRef, useState } from "react";
import { TextField, type TextFieldProps } from "./TextField";

export type PasswordFieldProps = Omit<TextFieldProps, "type" | "trailing">;

/** Campo de contraseña con botón mostrar u ocultar accesible (CHK039). */
export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(function PasswordField(
	{ leadingIcon, ...props },
	ref,
) {
	const [visible, setVisible] = useState(false);
	return (
		<TextField
			ref={ref}
			{...props}
			type={visible ? "text" : "password"}
			leadingIcon={leadingIcon ?? <Lock className="size-5" />}
			trailing={
				<button
					type="button"
					onClick={() => setVisible((value) => !value)}
					aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
					aria-pressed={visible}
					className="rounded p-1 text-texto-secundario hover:text-texto"
				>
					{visible ? (
						<EyeOff className="size-5" aria-hidden="true" />
					) : (
						<Eye className="size-5" aria-hidden="true" />
					)}
				</button>
			}
		/>
	);
});
