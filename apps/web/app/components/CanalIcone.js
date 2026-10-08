import Image from "next/image";
export default function CanalIcone({ olx = false }) {
	return (
		<span className="crm-channel-icon" aria-hidden="true">
			<Image
				src={olx ? "/canal-olx.svg" : "/garcia-logo-simples.png"}
				width={30}
				height={22}
				alt=""
			/>
		</span>
	);
}
