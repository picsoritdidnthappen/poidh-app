export default function ButtonCTA({ children }: { children: React.ReactNode }) {
  return (
    <div>
      {/* Only the floating create controls live inside .button. Keep refund light. */}
      <div
        className='flex items-center gap-x-2 whitespace-nowrap rounded-full border border-white bg-[#D1ECFF]/20 px-5 py-2 backdrop-blur-sm
          [.button_&]:bg-[#1864ad]/[0.87] [.button_&]:backdrop-blur-md [.button_&]:text-white [.button_&]:shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_2px_6px_rgba(0,0,0,0.12)]
          [html.dark_.button_&]:bg-[#245280]/80
          [html.cyber_.button_&]:!bg-[#12613d]/80
          [html.christmas_.button_&]:!bg-[#135c43]/80'
      >
        {children}
      </div>
    </div>
  );
}
