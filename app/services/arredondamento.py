import math


def arredondar_nota(valor: float) -> float:
    """Arredonda a nota para cima, de 0,5 em 0,5, olhando só a 1ª casa decimal.

    5,0 e 5,09 → 5,0 · 5,1 a 5,5 → 5,5 · 5,6 a 5,9 → 6,0.
    Regra combinada com a escola: a 2ª casa decimal não puxa a nota para cima.
    """
    # round(..., 6) evita que 5,1 guardado como 5,0999999 em ponto flutuante vire 5,0.
    decimos = math.floor(round(valor * 10, 6))
    return math.ceil(decimos / 5) / 2
