import useMediaQuery from '@mui/material/useMediaQuery'
import useEnfocarCampoVisible from '../../hooks/useEnfocarCampoVisible'
import { Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button } from '@heroui/react'

// Modal con formulario. En móvil ocupa toda la pantalla pegado arriba y la acción principal va en
// la cabecera (el teclado nunca la tapa); en escritorio es un modal centrado con la acción en el pie.
// `onCancelar`: acción del botón izquierdo si difiere de cerrar (p. ej. «Atrás»).
// `accion`: { label, onPress, isDisabled, isLoading, color }. `pie`: contenido extra junto a los botones (escritorio).
export default function AppModal({
  isOpen, onClose, onCancelar, titulo, accion, cancelarLabel = 'Cancelar', size = 'md', children, pie, bodyClassName = 'space-y-4', isDismissable = true,
}) {
  const movil = useMediaQuery('(max-width:639px)')
  useEnfocarCampoVisible(isOpen)

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={abierto => { if (!abierto) onClose?.() }}
      placement={movil ? 'top' : 'center'}
      size={movil ? 'full' : size}
      scrollBehavior="inside"
      isDismissable={isDismissable}
    >
      <ModalContent>
        {() => (
          <>
            {movil ? (
              <ModalHeader className="flex items-center gap-2 border-b border-divider px-3 py-2">
                <Button variant="light" className="min-h-11 min-w-0 px-3" onPress={onCancelar || onClose}>
                  {cancelarLabel}
                </Button>
                <span className="flex-1 truncate text-center text-base font-semibold text-default-900">{titulo}</span>
                {accion ? (
                  <Button
                    color={accion.color || 'primary'}
                    variant={accion.variant}
                    className="min-h-11 px-4"
                    onPress={accion.onPress}
                    isDisabled={accion.isDisabled}
                    isLoading={accion.isLoading}
                  >
                    {accion.label}
                  </Button>
                ) : <span className="w-16" />}
              </ModalHeader>
            ) : (
              <ModalHeader className="text-base font-semibold text-default-900">{titulo}</ModalHeader>
            )}
            <ModalBody className={`${bodyClassName} ${movil ? 'pb-[calc(1rem+env(safe-area-inset-bottom))]' : ''}`}>
              {children}
            </ModalBody>
            {!movil && (
              <ModalFooter>
                {pie}
                <Button variant="light" onPress={onCancelar || onClose}>{cancelarLabel}</Button>
                {accion && (
                  <Button
                    color={accion.color || 'primary'}
                    variant={accion.variant}
                    startContent={accion.icon}
                    onPress={accion.onPress}
                    isDisabled={accion.isDisabled}
                    isLoading={accion.isLoading}
                  >
                    {accion.label}
                  </Button>
                )}
              </ModalFooter>
            )}
          </>
        )}
      </ModalContent>
    </Modal>
  )
}
