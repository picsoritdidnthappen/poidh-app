export default function ButtonCTA({ children }: { children: React.ReactNode }) {
  return (
    <div>
      {/* Only the floating create controls live inside .button. Keep refund light. */}
      <div
        className='flex items-center gap-x-2 whitespace-nowrap rounded-full border border-white bg-[#D1ECFF]/20 px-5 py-2 backdrop-blur-sm
          [.button_&]:bg-[#15538e]/95 [.button_&]:text-white [.button_&]:shadow-[inset_0_1px_0_rgba(255,255,255,0.15),0_3px_12px_rgba(0,0,0,0.24)]
          [html.dark_.button_&]:bg-[#132b47]/95
          [html.cyber_.button_&]:!bg-[#09291c]/95
          [html.christmas_.button_&]:!bg-[#0f3d2e]/95'
      >
        {children}
      </div>
    </div>
  );
}
