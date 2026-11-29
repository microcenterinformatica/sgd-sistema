/** Nota final (arredondada de 0,5 em 0,5, para cima) com a nota da conta ao lado quando forem diferentes. */
export function NotaArredondada({ final, calculada }: { final: number; calculada: number }) {
  return (
    <>
      {final}
      {final !== calculada && (
        <span className="text-xs font-normal text-muted-foreground" title="Nota arredondada de 0,5 em 0,5, para cima">
          {" "}
          (calculada {calculada})
        </span>
      )}
    </>
  );
}
