import { NextRequest, NextResponse } from 'next/server'
import { validateGoogleToken, getAccessTokenFromRequest } from '@/app/lib/auth'
import { getSheetsClient, getUserPermissions } from '@/app/lib/sheets'

const SPREADSHEET_ID = '13Ht_fOQuLHDMNYqKFr3FjedtU9ZkKOp_2_zCOnjHKm8'

/**
 * POST /api/update
 * Actualiza una fila del sheet (solo si el usuario tiene permisos para ese ID)
 */
export async function POST(request: NextRequest) {
  try {
    // Verificar autenticación
    const accessToken = getAccessTokenFromRequest(request)
    if (!accessToken) {
      return NextResponse.json(
        { error: 'No autorizado. Token de acceso requerido.' },
        { status: 401 }
      )
    }

    // Validar token y obtener email del usuario
    const userInfo = await validateGoogleToken(accessToken)
    if (!userInfo) {
      return NextResponse.json(
        { error: 'Token inválido o expirado.' },
        { status: 401 }
      )
    }

    // Obtener datos del body
    const body = await request.json()
    const { rowNumber, values } = body

    if (!rowNumber || !values || !Array.isArray(values)) {
      return NextResponse.json(
        { error: 'rowNumber y values requeridos' },
        { status: 400 }
      )
    }

    // Si no es admin, verificar permisos
    if (!userInfo.isAdmin) {
      // Obtener el ID de la fila (primera columna)
      const rowId = values[0]
      if (!rowId) {
        return NextResponse.json(
          { error: 'ID de fila requerido' },
          { status: 400 }
        )
      }

      // Obtener IDs permitidos para el usuario
      const allowedIds = await getUserPermissions(accessToken, userInfo.email)
      const rowIdString = String(rowId).trim().toLowerCase()
      const allowedIdsLower = allowedIds.map(id => String(id).trim().toLowerCase())

      // Verificar que el usuario tiene permiso para editar esta fila
      if (!allowedIdsLower.includes(rowIdString)) {
        return NextResponse.json(
          { error: 'No tienes permiso para editar este registro' },
          { status: 403 }
        )
      }
    }

    // Actualizar la fila en el sheet
    const sheets = getSheetsClient(accessToken)
    const range = `A${rowNumber}:AM${rowNumber}`

    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: range,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [values],
      },
    })

    return NextResponse.json({
      success: true,
      message: 'Registro actualizado correctamente',
    })
  } catch (error: any) {
    console.error('Error en API /api/update:', error)
    return NextResponse.json(
      { error: 'Error interno del servidor', details: error.message },
      { status: 500 }
    )
  }
}

